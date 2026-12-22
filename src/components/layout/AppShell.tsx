import React, { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bell,
  Bot,
  Building2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Kanban,
  LayoutDashboard,
  Megaphone,
  Menu,
  MessageSquare,
  Package,
  PhoneCall,
  PhoneIncoming,
  PhoneMissed,
  PhoneOff,
  Plug,
  RotateCcw,
  Settings,
  ShieldCheck,
  Target,
  User,
  X,
} from 'lucide-react';
import type { CallOutcome, PageId } from '../../domain/models';
import { formatDateTimeFa, labelForCallOutcome } from '../../domain/formatters';
import { useSalesEngine } from '../../state/store';
import {
  Button,
  ConfirmDialog,
  IconButton,
  SearchInput,
  StatusBadge,
  selectClass,
} from '../ui/Primitives';

interface NavGroup {
  id: string;
  label: string;
  items: {
    id: PageId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: 'approvals' | 'missedCalls' | 'unreadMessages' | 'tasks';
  }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'workspace',
    label: 'فضای کاری',
    items: [{ id: 'dashboard', label: 'داشبورد', icon: LayoutDashboard }],
  },
  {
    id: 'growth',
    label: 'رشد و بازار',
    items: [
      { id: 'products', label: 'محصولات', icon: Package },
      { id: 'campaigns', label: 'کمپین‌ها', icon: Megaphone },
      { id: 'prospects', label: 'مشتریان بالقوه', icon: Building2 },
      { id: 'audiences', label: 'مخاطبان هدف', icon: Target },
    ],
  },
  {
    id: 'communications',
    label: 'ارتباطات',
    items: [
      { id: 'inbox', label: 'صندوق پیام', icon: MessageSquare, badge: 'unreadMessages' },
      { id: 'calls', label: 'تماس‌ها', icon: PhoneCall, badge: 'missedCalls' },
    ],
  },
  {
    id: 'sales',
    label: 'فروش',
    items: [
      { id: 'pipeline', label: 'پایپ‌لاین فروش', icon: Kanban },
      { id: 'tasks', label: 'وظایف', icon: CheckSquare, badge: 'tasks' },
    ],
  },
  {
    id: 'intelligence',
    label: 'هوش و تحلیل',
    items: [
      { id: 'agents', label: 'AI Agents', icon: Bot },
      { id: 'analytics', label: 'گزارش‌ها و تحلیل', icon: BarChart3 },
    ],
  },
  {
    id: 'admin',
    label: 'مدیریت',
    items: [
      { id: 'approvals', label: 'مرکز تأییدها', icon: ShieldCheck, badge: 'approvals' },
      { id: 'integrations', label: 'اتصال‌ها', icon: Plug },
      { id: 'settings', label: 'تنظیمات', icon: Settings },
    ],
  },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    state,
    appMode,
    localPrefs,
    nav,
    navigate,
    globalSearch,
    setGlobalSearch,
    simulateIncomingCall,
    resetDemoData,
    toasts,
    dismissToast,
  } = useSalesEngine();

  const [compact, setCompact] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [notifOpen, setNotifOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const pendingApprovalsCount = state.approvals.filter((a) => a.status === 'pending').length;
  const missedCallsCount = state.calls.filter((c) => c.status === 'missed').length;
  const unreadMessagesCount = state.conversations.reduce((s, c) => s + c.unreadCount, 0);
  const openTasksCount = state.tasks.filter((t) => t.status !== 'done').length;

  const healthyIntegrations = state.integrations.filter((i) => i.status === 'connected').length;
  const totalIntegrations = state.integrations.length;

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (q.length < 2) return null;
    const products = state.products.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 3);
    const campaigns = state.campaigns.filter((c) => c.name.toLowerCase().includes(q)).slice(0, 3);
    const companies = state.companies
      .filter((co) => co.name.toLowerCase().includes(q) || co.domain.includes(q))
      .slice(0, 4);
    const individuals = state.contacts
      .filter(
        (ct) =>
          ct.companyId === null &&
          (ct.name.toLowerCase().includes(q) || ct.phone.includes(q) || ct.email.toLowerCase().includes(q))
      )
      .slice(0, 3);
    return { products, campaigns, companies, individuals };
  }, [globalSearch, state.products, state.campaigns, state.companies, state.contacts]);

  const badgeCount = (badge?: NavGroup['items'][number]['badge']): number => {
    if (badge === 'approvals') return pendingApprovalsCount;
    if (badge === 'missedCalls') return missedCallsCount;
    if (badge === 'unreadMessages') return unreadMessagesCount;
    if (badge === 'tasks') return openTasksCount;
    return 0;
  };

  const toggleGroup = (groupId: string) => {
    setCollapsedGroups((prev) => ({ ...prev, [groupId]: !prev[groupId] }));
  };

  const sidebarBody = (isMobile = false) => (
    <div className="flex flex-col h-full bg-[#0e131a] border-l border-[#1f2a38]">
      {/* Brand header */}
      <div className="h-14 px-4 flex items-center justify-between border-b border-[#1f2a38] shrink-0">
        {(!compact || isMobile) && (
          <button
            type="button"
            onClick={() => {
              navigate({ page: 'dashboard' });
              if (isMobile) setMobileMenuOpen(false);
            }}
            className="text-base font-semibold tracking-tight text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sales Engine
          </button>
        )}
        {isMobile ? (
          <IconButton label="بستن منو" onClick={() => setMobileMenuOpen(false)}>
            <X className="w-4 h-4" />
          </IconButton>
        ) : (
          <IconButton
            label={compact ? 'باز کردن منو' : 'جمع کردن منو'}
            onClick={() => setCompact((v) => !v)}
          >
            {compact ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
          </IconButton>
        )}
      </div>

      {/* Navigation groups */}
      <nav aria-label="منوی اصلی" className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4">
        {NAV_GROUPS.map((group) => {
          const isCollapsed = collapsedGroups[group.id] && !compact;
          return (
            <div key={group.id}>
              {(!compact || isMobile) && (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="w-full flex items-center justify-between px-2 py-1 text-[11px] font-medium text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
                >
                  <span>{group.label}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${isCollapsed ? 'rotate-90' : ''}`}
                  />
                </button>
              )}
              {!isCollapsed && (
                <ul className="mt-1 space-y-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = nav.page === item.id;
                    const count = badgeCount(item.badge);
                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          title={compact && !isMobile ? item.label : undefined}
                          aria-label={item.label}
                          aria-current={active ? 'page' : undefined}
                          onClick={() => {
                            navigate({ page: item.id });
                            if (isMobile) setMobileMenuOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#18202c] text-blue-400'
                              : 'text-slate-300 hover:bg-[#141b25] hover:text-slate-100'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                            {(!compact || isMobile) && (
                              <span className="truncate">{item.label}</span>
                            )}
                          </span>
                          {(!compact || isMobile) && count > 0 && (
                            <span
                              className={`text-[11px] tabular-nums ${
                                item.badge === 'missedCalls'
                                  ? 'text-rose-400'
                                  : item.badge === 'approvals'
                                    ? 'text-amber-400'
                                    : 'text-slate-400'
                              }`}
                            >
                              {count}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </nav>

      {/* Bottom demo reset action */}
      {(!compact || isMobile) && (
        <div className="p-3 border-t border-[#1f2a38] space-y-2 shrink-0">
          <button
            type="button"
            disabled={appMode !== 'demo'}
            onClick={() => setResetConfirmOpen(true)}
            className="w-full flex items-center gap-2 px-2.5 py-2 text-xs text-slate-400 hover:text-slate-100 hover:bg-[#18202c] rounded-md transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>بازنشانی داده‌های دمو</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#0b0f14] text-slate-100 overflow-x-hidden">
      {/* Desktop right sidebar */}
      <aside
        className={`hidden lg:block shrink-0 sticky top-0 h-screen transition-none ${
          compact ? 'w-[60px]' : 'w-[240px]'
        }`}
      >
        {sidebarBody(false)}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden bg-black/60 flex justify-start"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileMenuOpen(false);
          }}
        >
          <aside className="w-[260px] h-full">{sidebarBody(true)}</aside>
        </div>
      )}

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="sticky top-0 z-30 h-14 bg-[#0e131a]/95 backdrop-blur border-b border-[#1f2a38] px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0 flex-1 max-w-md">
            <IconButton
              label="باز کردن منوی ناوبری"
              className="lg:hidden"
              onClick={() => setMobileMenuOpen(true)}
            >
              <Menu className="w-4 h-4" />
            </IconButton>

            <div className="relative flex-1 min-w-0">
              <SearchInput
                value={globalSearch}
                onChange={setGlobalSearch}
                placeholder="جستجو در محصولات، کمپین‌ها و شرکت‌ها..."
                ariaLabel="جستجوی سراسری"
              />
              {searchResults && (
                <div className="absolute top-full right-0 left-0 mt-1.5 bg-[#121821] border border-[#2b394b] rounded-lg p-2 z-50 space-y-2">
                  {searchResults.products.length === 0 &&
                    searchResults.campaigns.length === 0 &&
                    searchResults.companies.length === 0 &&
                    searchResults.individuals.length === 0 && (
                      <p className="text-xs text-slate-500 p-2">نتیجه‌ای یافت نشد.</p>
                    )}
                  {searchResults.companies.length > 0 && (
                    <div>
                      <div className="text-[11px] text-slate-500 px-2 pb-1">شرکت‌ها</div>
                      {searchResults.companies.map((co) => (
                        <button
                          key={co.id}
                          type="button"
                          onClick={() => {
                            navigate({ page: 'prospects', selectedCompanyId: co.id });
                            setGlobalSearch('');
                          }}
                          className="w-full text-right px-2 py-1.5 text-xs text-slate-200 hover:bg-[#18202c] rounded flex items-center justify-between cursor-pointer"
                        >
                          <span className="truncate">{co.name}</span>
                          <span className="text-slate-500 ltr text-[11px]">{co.domain}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.individuals.length > 0 && (
                    <div>
                      <div className="text-[11px] text-slate-500 px-2 pb-1">افراد مستقل (B2C)</div>
                      {searchResults.individuals.map((ct) => (
                        <button
                          key={ct.id}
                          type="button"
                          onClick={() => {
                            navigate({ page: 'prospects' });
                            setGlobalSearch('');
                          }}
                          className="w-full text-right px-2 py-1.5 text-xs text-slate-200 hover:bg-[#18202c] rounded flex items-center justify-between cursor-pointer"
                        >
                          <span className="truncate">{ct.name}</span>
                          <span className="text-slate-500 ltr font-mono text-[11px]">{ct.phone}</span>
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.campaigns.length > 0 && (
                    <div>
                      <div className="text-[11px] text-slate-500 px-2 pb-1">کمپین‌ها</div>
                      {searchResults.campaigns.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            navigate({ page: 'campaigns', selectedCampaignId: c.id });
                            setGlobalSearch('');
                          }}
                          className="w-full text-right px-2 py-1.5 text-xs text-slate-200 hover:bg-[#18202c] rounded cursor-pointer truncate"
                        >
                          {c.name}
                        </button>
                      ))}
                    </div>
                  )}
                  {searchResults.products.length > 0 && (
                    <div>
                      <div className="text-[11px] text-slate-500 px-2 pb-1">محصولات</div>
                      {searchResults.products.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            navigate({ page: 'products', selectedProductId: p.id });
                            setGlobalSearch('');
                          }}
                          className="w-full text-right px-2 py-1.5 text-xs text-slate-200 hover:bg-[#18202c] rounded cursor-pointer truncate"
                        >
                          {p.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {appMode === 'demo' && (
              <>
                <div className="hidden sm:inline-flex shrink-0">
                  <Button
                    size="sm"
                    variant="primary"
                    icon={<PhoneIncoming className="w-3.5 h-3.5" />}
                    onClick={() => simulateIncomingCall({ missed: false })}
                  >
                    شبیه‌سازی تماس ورودی
                  </Button>
                </div>
                <div className="hidden xl:inline-flex shrink-0">
                  <Button
                    size="sm"
                    variant="ghost"
                    icon={<PhoneMissed className="w-3.5 h-3.5 text-rose-400" />}
                    onClick={() => simulateIncomingCall({ missed: true })}
                  >
                    تماس ازدست‌رفته
                  </Button>
                </div>
              </>
            )}

            <button
              type="button"
              onClick={() => navigate({ page: 'integrations' })}
              title="وضعیت اتصال‌های دمو"
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200 hover:bg-[#18202c] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              <span className="tabular-nums">
                {healthyIntegrations}/{totalIntegrations} اتصال
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate({ page: 'approvals' })}
              aria-label={`درخواست‌های در انتظار تأیید: ${pendingApprovalsCount}`}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-amber-300 hover:bg-[#18202c] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span className="tabular-nums">{pendingApprovalsCount} تأیید</span>
            </button>

            <div className="relative">
              <IconButton label="اعلان‌ها و رویدادهای اخیر" onClick={() => setNotifOpen((v) => !v)}>
                <Bell className="w-4 h-4" />
              </IconButton>
              {notifOpen && (
                <div className="absolute left-0 top-full mt-2 w-80 bg-[#121821] border border-[#2b394b] rounded-lg p-3 z-50">
                  <div className="flex items-center justify-between pb-2 mb-2 border-b border-[#1f2a38]">
                    <span className="text-xs font-semibold text-slate-200">رویدادهای اخیر</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-500 hover:text-slate-300 cursor-pointer"
                    >
                      بستن
                    </button>
                  </div>
                  <div className="space-y-2.5 max-h-72 overflow-y-auto">
                    {state.activities.slice(0, 6).map((act) => (
                      <div key={act.id} className="text-xs border-b border-[#1f2a38] pb-2 last:border-0 last:pb-0">
                        <div className="text-slate-200 font-medium">{act.title}</div>
                        <div className="text-slate-500 mt-0.5 line-clamp-2">{act.description}</div>
                        <div className="text-[11px] text-slate-600 mt-1 tabular-nums">
                          {formatDateTimeFa(act.timestamp)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate({ page: 'settings' })}
              aria-label="پروفایل کاربری و تنظیمات"
              className="inline-flex items-center gap-2 pr-2 pl-2.5 py-1.5 rounded-md hover:bg-[#18202c] text-xs text-slate-200 shrink-0 cursor-pointer"
            >
              <User className="w-4 h-4 text-slate-400" />
              <span className="hidden md:inline whitespace-nowrap">{state.settings.ownerName}</span>
            </button>
          </div>
        </header>

        {/* Quiet demo data notice bar */}
        {localPrefs.demoBannerVisible && appMode === 'demo' && (
          <div className="px-4 lg:px-6 py-1.5 bg-[#0e131a] border-b border-[#1f2a38] flex items-center justify-between gap-4 text-[11px] text-slate-400">
            <span>
              حالت شبیه‌سازی (دمو) فعال است · تمام داده‌ها، شرکت‌ها، تماس‌های VoIP و پیام‌ها ساختگی هستند و در مرورگر ذخیره می‌شوند.
            </span>
            <button
              type="button"
              onClick={() => simulateIncomingCall({ missed: false })}
              className="sm:hidden text-blue-400 font-medium whitespace-nowrap shrink-0 cursor-pointer"
            >
              تست تماس
            </button>
          </div>
        )}

        {/* Active page viewport */}
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto animate-fade-in">
          {children}
        </main>
      </div>

      {/* Live Incoming Call Overlay */}
      <LiveCallOverlay />

      {/* Toast stack */}
      <div
        aria-live="polite"
        className="fixed bottom-4 left-4 z-50 flex flex-col gap-2 w-[320px] max-w-[calc(100vw-2rem)]"
      >
        {toasts.map((t) => {
          const border =
            t.tone === 'success'
              ? 'border-emerald-500/40'
              : t.tone === 'error'
                ? 'border-rose-500/40'
                : t.tone === 'warning'
                  ? 'border-amber-500/40'
                  : 'border-blue-500/40';
          return (
            <div
              key={t.id}
              className={`bg-[#121821] border ${border} rounded-lg px-4 py-3 flex items-start justify-between gap-3 animate-fade-in`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-100">{t.title}</div>
                {t.description && (
                  <div className="text-xs text-slate-400 mt-0.5 leading-relaxed">{t.description}</div>
                )}
              </div>
              <button
                type="button"
                aria-label="بستن اعلان"
                onClick={() => dismissToast(t.id)}
                className="text-slate-500 hover:text-slate-200 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={resetConfirmOpen}
        title="بازنشانی داده‌های دمو"
        message="آیا مطمئن هستید که می‌خواهید تمام تغییرات ذخیره شده در مرورگر پاک شوند و داده‌های اولیه دمو بازگردانی شوند؟"
        confirmLabel="بازنشانی کامل"
        danger
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          resetDemoData();
          setResetConfirmOpen(false);
        }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Global Live Call Overlay                                                    */
/* -------------------------------------------------------------------------- */

function LiveCallOverlay() {
  const {
    state,
    liveCallId,
    dismissLiveCall,
    answerLiveCall,
    recordCallOutcome,
    navigate,
  } = useSalesEngine();

  const [outcome, setOutcome] = useState<CallOutcome>('demo_requested');
  const [isQualified, setIsQualified] = useState(true);
  const [notes, setNotes] = useState('');
  const [createOpp, setCreateOpp] = useState(true);

  const call = state.calls.find((c) => c.id === liveCallId);
  if (!call) return null;

  const company = call.companyId ? state.companies.find((co) => co.id === call.companyId) : undefined;
  const contact = call.contactId ? state.contacts.find((ct) => ct.id === call.contactId) : undefined;
  const campaign = call.campaignId ? state.campaigns.find((c) => c.id === call.campaignId) : undefined;
  const product = call.productId ? state.products.find((p) => p.id === call.productId) : undefined;
  const match = state.productMatches.find(
    (m) =>
      m.productId === call.productId &&
      ((call.companyId && m.targetType === 'company' && m.companyId === call.companyId) ||
        (!call.companyId && call.contactId && m.targetType === 'individual' && m.contactId === call.contactId))
  );
  const lastConv = state.conversations.find((cv) =>
    call.companyId
      ? cv.targetType === 'company' && cv.companyId === call.companyId
      : Boolean(call.contactId) && cv.targetType === 'individual' && cv.contactId === call.contactId
  );
  const lastMsg = lastConv?.messages[lastConv.messages.length - 1];
  const canCreateOpp = Boolean(call.companyId || call.contactId);

  return (
    <div
      role="dialog"
      aria-label="تماس ورودی زنده (شبیه‌سازی)"
      className="fixed bottom-4 right-4 z-50 w-[390px] max-w-[calc(100vw-2rem)] bg-[#121821] border border-blue-500/50 rounded-lg p-4 animate-fade-in"
    >
      <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#1f2a38]">
        <div>
          <StatusBadge
            label={call.status === 'ringing' ? 'تماس ورودی زنده (شبیه‌سازی)' : 'تماس پاسخ داده شد'}
            tone={call.status === 'ringing' ? 'info' : 'success'}
          />
          <h3 className="text-sm font-semibold text-slate-100 mt-1.5">
            {company?.name ?? contact?.name ?? 'تماس‌گیرنده ناشناس'}
          </h3>
          <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 flex-wrap">
            {company && contact && <span>{contact.name}</span>}
            {company && contact && <span aria-hidden="true">·</span>}
            <span className="ltr font-mono text-slate-300">{call.sourceNumber}</span>
          </div>
        </div>
        <IconButton label="بستن کارت تماس" onClick={dismissLiveCall}>
          <X className="w-4 h-4" />
        </IconButton>
      </div>

      <div className="py-3 space-y-2 text-xs border-b border-[#1f2a38]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500">شماره مقصد (DID):</span>
          <span className="ltr font-mono text-slate-200">{call.dialedDid}</span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500">کمپین منتسب:</span>
          <span className="text-slate-200 truncate max-w-[220px]">
            {campaign?.name ?? 'نامشخص (Unknown Attribution)'}
          </span>
        </div>
        {product && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">محصول مرتبط:</span>
            <span className="text-slate-200 truncate max-w-[220px]">{product.name}</span>
          </div>
        )}
        {match && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">امتیاز تناسب:</span>
            <span className="text-emerald-400 font-semibold tabular-nums">
              {match.fitScore} / 100
            </span>
          </div>
        )}
        {campaign?.offer.title && (
          <div className="pt-1 text-slate-300 bg-[#0e131a] border border-[#1f2a38] rounded p-2">
            <div className="text-[11px] text-slate-500 mb-0.5">پیشنهاد فعال کمپین</div>
            {campaign.offer.title}
          </div>
        )}
        {lastMsg && (
          <div className="text-slate-400 text-[11px] leading-relaxed line-clamp-2">
            آخرین پیام: {lastMsg.text}
          </div>
        )}
      </div>

      {call.status === 'ringing' ? (
        <div className="pt-3 flex items-center gap-2">
          <Button
            variant="success"
            className="flex-1"
            icon={<PhoneCall className="w-4 h-4" />}
            onClick={() => answerLiveCall(call.id)}
          >
            پاسخگویی
          </Button>
          <Button
            variant="danger"
            icon={<PhoneOff className="w-4 h-4" />}
            onClick={dismissLiveCall}
          >
            بستن
          </Button>
        </div>
      ) : (
        <div className="pt-3 space-y-2.5">
          <div>
            <label htmlFor="live-call-outcome" className="block text-[11px] text-slate-400 mb-1">
              نتیجه تماس
            </label>
            <select
              id="live-call-outcome"
              value={outcome}
              onChange={(e) => {
                const next = e.target.value as CallOutcome;
                setOutcome(next);
                setIsQualified(next !== 'unqualified' && next !== 'lost');
              }}
              className={selectClass}
            >
              {(
                [
                  'demo_requested',
                  'price_requested',
                  'interested',
                  'follow_up_required',
                  'negotiation',
                  'won',
                  'lost',
                  'unqualified',
                ] as CallOutcome[]
              ).map((o) => (
                <option key={o} value={o}>
                  {labelForCallOutcome(o)}
                </option>
              ))}
            </select>
          </div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={2}
            placeholder="یادداشت فروش پس از تماس..."
            className="w-full bg-[#0b0f14] border border-[#243142] rounded-md px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
          />
          <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={isQualified}
              onChange={(e) => setIsQualified(e.target.checked)}
              className="accent-blue-500"
            />
            <span>تماس واجد شرایط (Qualified Inbound Call)</span>
          </label>
          {canCreateOpp && (
            <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={createOpp}
                onChange={(e) => setCreateOpp(e.target.checked)}
                className="accent-blue-500"
              />
              <span>ایجاد فرصت فروش در Sales Pipeline</span>
            </label>
          )}
          <div className="flex items-center gap-2 pt-1">
            <Button
              variant="primary"
              size="sm"
              className="flex-1"
              onClick={() => {
                recordCallOutcome(call.id, outcome, isQualified, notes, Boolean(canCreateOpp && createOpp));
                if (canCreateOpp && createOpp) {
                  navigate({ page: 'pipeline' });
                }
              }}
            >
              ثبت نتیجه و پایان
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
