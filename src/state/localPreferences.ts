import type { PageId } from '../domain/models';

export const NAV_STORAGE_KEY = 'sales_engine_nav_v1';
export const PREFS_STORAGE_KEY = 'sales_engine_prefs_v1';

export interface NavigationContext {
  page: PageId;
  selectedProductId?: string | null;
  selectedCampaignId?: string | null;
  selectedCompanyId?: string | null;
  openWizardForProductId?: string | null;
  campaignDetailTab?: string | null;
}

export interface LocalUiPreferences {
  demoBannerVisible: boolean;
  sidebarCompact: boolean;
}

const VALID_PAGES = new Set<PageId>([
  'dashboard',
  'products',
  'campaigns',
  'prospects',
  'audiences',
  'inbox',
  'calls',
  'pipeline',
  'tasks',
  'agents',
  'analytics',
  'approvals',
  'integrations',
  'settings',
]);

export function loadLocalNavigation(): NavigationContext {
  try {
    const raw = sessionStorage.getItem(NAV_STORAGE_KEY);
    if (!raw) return { page: 'dashboard' };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { page: 'dashboard' };
    const rec = parsed as Record<string, unknown>;
    const page =
      typeof rec.page === 'string' && VALID_PAGES.has(rec.page as PageId)
        ? (rec.page as PageId)
        : 'dashboard';
    return {
      page,
      selectedProductId: typeof rec.selectedProductId === 'string' ? rec.selectedProductId : null,
      selectedCampaignId: typeof rec.selectedCampaignId === 'string' ? rec.selectedCampaignId : null,
      selectedCompanyId: typeof rec.selectedCompanyId === 'string' ? rec.selectedCompanyId : null,
      openWizardForProductId:
        typeof rec.openWizardForProductId === 'string' ? rec.openWizardForProductId : null,
      campaignDetailTab: typeof rec.campaignDetailTab === 'string' ? rec.campaignDetailTab : null,
    };
  } catch {
    return { page: 'dashboard' };
  }
}

export function saveLocalNavigation(nav: NavigationContext): void {
  try {
    sessionStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(nav));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalPreferences(): LocalUiPreferences {
  const defaults: LocalUiPreferences = {
    demoBannerVisible: true,
    sidebarCompact: false,
  };
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return defaults;
    const rec = parsed as Record<string, unknown>;
    return {
      demoBannerVisible:
        typeof rec.demoBannerVisible === 'boolean'
          ? rec.demoBannerVisible
          : defaults.demoBannerVisible,
      sidebarCompact:
        typeof rec.sidebarCompact === 'boolean' ? rec.sidebarCompact : defaults.sidebarCompact,
    };
  } catch {
    return defaults;
  }
}

export function saveLocalPreferences(prefs: LocalUiPreferences): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
