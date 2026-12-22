import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  ActivityEvent,
  Agent,
  ApprovalItem,
  Audience,
  CallOutcome,
  CallRecord,
  Campaign,
  CampaignEnrollment,
  Company,
  Contact,
  Conversation,
  Integration,
  Opportunity,
  OpportunityStage,
  PageId,
  Product,
  ProductMatch,
  ReplyIntent,
  SalesEngineState,
  TaskItem,
  Workflow,
  WorkflowExecution,
} from '../domain/models';
import {
  attributeIncomingCall,
  calculateQualificationScore,
  checkDuplicateCompany,
  DEFAULT_WEIGHTS,
  determineQualificationStatus,
  normalizeDomain,
  normalizePhone,
} from '../domain/logic';
import { createSeedState, SCHEMA_VERSION } from '../mock/seedData';

const STORAGE_KEY = 'sales_engine_state_v1';
const NAV_STORAGE_KEY = 'sales_engine_nav_v1';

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

const REQUIRED_ARRAY_KEYS: (keyof SalesEngineState)[] = [
  'products',
  'companies',
  'contacts',
  'individuals',
  'productMatches',
  'audiences',
  'campaigns',
  'enrollments',
  'workflows',
  'executions',
  'agents',
  'agentRuns',
  'conversations',
  'calls',
  'opportunities',
  'tasks',
  'approvals',
  'activities',
  'integrations',
  'analyticsEvents',
];

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'warning' | 'error' | 'info';
}

export interface NavigationContext {
  page: PageId;
  selectedProductId?: string | null;
  selectedCampaignId?: string | null;
  selectedCompanyId?: string | null;
  openWizardForProductId?: string | null;
  campaignDetailTab?: string | null;
}

interface SalesEngineContextValue {
  state: SalesEngineState;
  nav: NavigationContext;
  toasts: ToastItem[];
  liveCallId: string | null;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  navigate: (next: Partial<NavigationContext> & { page: PageId }) => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  resetDemoData: () => void;

  // Products
  saveProduct: (product: Product) => void;
  deleteProduct: (id: string) => void;

  // Campaigns & Workflows
  createCampaign: (campaign: Campaign, workflow: Workflow) => void;
  updateCampaignStatus: (id: string, status: Campaign['status']) => void;
  updateCampaign: (campaign: Campaign) => void;
  saveWorkflow: (workflow: Workflow) => void;
  recordWorkflowExecution: (execution: WorkflowExecution) => void;

  // Prospects, Contacts & Deduplication
  addCompany: (
    company: Omit<Company, 'id' | 'createdAt' | 'lastActivityAt' | 'domain'>,
    contact?: Omit<Contact, 'id' | 'companyId' | 'createdAt'>,
    allowForceMerge?: boolean
  ) => { ok: true; companyId: string } | { ok: false; matchedCompany: Company; matchedBy: string[] };
  addProductMatch: (match: ProductMatch) => void;
  enrollCompanyInCampaign: (campaignId: string, companyId: string, contactId?: string) => void;
  updateEnrollmentStage: (enrollmentId: string, stage: CampaignEnrollment['funnelStage']) => void;
  addCompanyNote: (companyId: string, note: string) => void;
  toggleDoNotContact: (contactId: string) => void;
  runDiscoverySimulation: (campaignId: string) => number;
  addAudience: (audience: Audience) => void;

  // Conversations
  sendMessage: (conversationId: string, text: string, channel: Conversation['channel']) => void;
  simulateInboundReply: (conversationId: string, intent: ReplyIntent, text: string) => void;

  // Calls & Live Call Overlay
  simulateIncomingCall: (opts?: { missed?: boolean; campaignId?: string; companyId?: string; unknownCaller?: boolean }) => CallRecord;
  dismissLiveCall: () => void;
  answerLiveCall: (callId: string) => void;
  recordCallOutcome: (
    callId: string,
    outcome: CallOutcome,
    isQualified: boolean,
    notes: string,
    createOpp?: boolean
  ) => void;

  // Sales Pipeline & Tasks
  createOpportunity: (opp: Omit<Opportunity, 'id' | 'createdAt' | 'updatedAt'>) => Opportunity;
  moveOpportunityStage: (oppId: string, stage: OpportunityStage, lossReason?: string) => void;
  createTask: (task: Omit<TaskItem, 'id' | 'createdAt'>) => void;
  updateTaskStatus: (taskId: string, status: TaskItem['status']) => void;
  deleteTask: (taskId: string) => void;

  // Approvals, Agents, Integrations, Settings
  decideApproval: (id: string, status: ApprovalItem['status'], note?: string) => void;
  toggleAgentEnabled: (agentId: string) => void;
  triggerAgentDemoRun: (agentId: string) => void;
  updateIntegration: (id: string, patch: Partial<Integration>) => void;
  updateSettings: (patch: Partial<SalesEngineState['settings']>) => void;
}

const SalesEngineContext = createContext<SalesEngineContextValue | null>(null);

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function isValidState(value: unknown): value is SalesEngineState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.schemaVersion !== SCHEMA_VERSION) return false;
  for (const key of REQUIRED_ARRAY_KEYS) {
    if (!Array.isArray(candidate[key])) return false;
  }
  const settings = candidate.settings;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return false;
  return typeof (settings as Record<string, unknown>).ownerName === 'string';
}

function loadInitialState(): SalesEngineState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedState();
    const parsed: unknown = JSON.parse(raw);
    if (!isValidState(parsed)) {
      return createSeedState();
    }
    return parsed;
  } catch {
    return createSeedState();
  }
}

function loadInitialNav(): NavigationContext {
  try {
    const raw = sessionStorage.getItem(NAV_STORAGE_KEY);
    if (!raw) return { page: 'dashboard' };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { page: 'dashboard' };
    const rec = parsed as Record<string, unknown>;
    const page = typeof rec.page === 'string' && VALID_PAGES.has(rec.page as PageId)
      ? (rec.page as PageId)
      : 'dashboard';
    return {
      page,
      selectedProductId: typeof rec.selectedProductId === 'string' ? rec.selectedProductId : null,
      selectedCampaignId: typeof rec.selectedCampaignId === 'string' ? rec.selectedCampaignId : null,
      selectedCompanyId: typeof rec.selectedCompanyId === 'string' ? rec.selectedCompanyId : null,
      openWizardForProductId: typeof rec.openWizardForProductId === 'string' ? rec.openWizardForProductId : null,
      campaignDetailTab: typeof rec.campaignDetailTab === 'string' ? rec.campaignDetailTab : null,
    };
  } catch {
    return { page: 'dashboard' };
  }
}

export function SalesEngineProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<SalesEngineState>(loadInitialState);
  const [nav, setNav] = useState<NavigationContext>(loadInitialNav);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [liveCallId, setLiveCallId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }
  }, [state]);

  useEffect(() => {
    try {
      sessionStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(nav));
    } catch {
      // ignore storage quota errors
    }
  }, [nav]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const appendActivity = (
    prev: SalesEngineState,
    event: Omit<ActivityEvent, 'id' | 'timestamp'>
  ): ActivityEvent[] => [
    { ...event, id: uid('act'), timestamp: new Date().toISOString() },
    ...prev.activities.slice(0, 49),
  ];

  const navigate = useCallback((next: Partial<NavigationContext> & { page: PageId }) => {
    setNav((prev) => ({
      ...prev,
      page: next.page,
      selectedProductId: next.selectedProductId !== undefined ? next.selectedProductId : prev.page === next.page ? prev.selectedProductId : null,
      selectedCampaignId: next.selectedCampaignId !== undefined ? next.selectedCampaignId : prev.page === next.page ? prev.selectedCampaignId : null,
      selectedCompanyId: next.selectedCompanyId !== undefined ? next.selectedCompanyId : prev.page === next.page ? prev.selectedCompanyId : null,
      openWizardForProductId: next.openWizardForProductId ?? null,
      campaignDetailTab: next.campaignDetailTab ?? null,
    }));
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = createSeedState();
    setState(fresh);
    setLiveCallId(null);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(fresh));
    } catch {
      // ignore storage quota errors
    }
    pushToast({
      title: 'داده‌های دمو بازنشانی شد',
      description: 'تمام محصولات، کمپین‌ها، تماس‌ها و فرصت‌ها به حالت اولیه برگشتند.',
      tone: 'info',
    });
  }, [pushToast]);

  const saveProduct = useCallback(
    (product: Product) => {
      setState((prev) => {
        const exists = prev.products.some((p) => p.id === product.id);
        const now = new Date().toISOString();
        const updated = exists
          ? prev.products.map((p) => (p.id === product.id ? { ...product, updatedAt: now } : p))
          : [{ ...product, createdAt: now, updatedAt: now }, ...prev.products];
        return {
          ...prev,
          products: updated,
          activities: appendActivity(prev, {
            type: 'product',
            title: exists ? `محصول «${product.name}» به‌روزرسانی شد` : `محصول جدید «${product.name}» ثبت شد`,
            description: `وضعیت آمادگی: ${product.readiness}`,
            productId: product.id,
          }),
        };
      });
      pushToast({ title: 'محصول با موفقیت ذخیره شد', tone: 'success' });
    },
    [pushToast]
  );

  const deleteProduct = useCallback(
    (id: string) => {
      setState((prev) => {
        const target = prev.products.find((p) => p.id === id);
        return {
          ...prev,
          products: prev.products.filter((p) => p.id !== id),
          activities: appendActivity(prev, {
            type: 'product',
            title: `محصول «${target?.name ?? id}» حذف شد`,
            description: 'حذف از مخزن محصولات دمو',
          }),
        };
      });
      pushToast({ title: 'محصول حذف شد', tone: 'warning' });
    },
    [pushToast]
  );

  const createCampaign = useCallback(
    (campaign: Campaign, workflow: Workflow) => {
      setState((prev) => ({
        ...prev,
        campaigns: [campaign, ...prev.campaigns],
        workflows: [workflow, ...prev.workflows],
        activities: appendActivity(prev, {
          type: 'campaign',
          title: `کمپین جدید «${campaign.name}» ایجاد شد`,
          description: `شماره ردیابی تماس: ${campaign.dedicatedDid}`,
          campaignId: campaign.id,
          productId: campaign.productId,
        }),
      }));
      pushToast({
        title: 'کمپین و Workflow ساخته شد',
        description: campaign.name,
        tone: 'success',
      });
    },
    [pushToast]
  );

  const updateCampaign = useCallback((campaign: Campaign) => {
    setState((prev) => ({
      ...prev,
      campaigns: prev.campaigns.map((c) =>
        c.id === campaign.id ? { ...campaign, updatedAt: new Date().toISOString() } : c
      ),
    }));
  }, []);

  const updateCampaignStatus = useCallback(
    (id: string, status: Campaign['status']) => {
      setState((prev) => {
        const camp = prev.campaigns.find((c) => c.id === id);
        return {
          ...prev,
          campaigns: prev.campaigns.map((c) =>
            c.id === id ? { ...c, status, updatedAt: new Date().toISOString() } : c
          ),
          activities: appendActivity(prev, {
            type: 'campaign',
            title: `تغییر وضعیت کمپین «${camp?.name ?? ''}»`,
            description: `وضعیت جدید: ${status}`,
            campaignId: id,
          }),
        };
      });
      pushToast({ title: 'وضعیت کمپین به‌روزرسانی شد', tone: 'info' });
    },
    [pushToast]
  );

  const saveWorkflow = useCallback(
    (workflow: Workflow) => {
      setState((prev) => {
        const exists = prev.workflows.some((w) => w.id === workflow.id);
        const nextWf = {
          ...workflow,
          version: exists ? workflow.version + 1 : 1,
          updatedAt: new Date().toISOString(),
        };
        return {
          ...prev,
          workflows: exists
            ? prev.workflows.map((w) => (w.id === workflow.id ? nextWf : w))
            : [nextWf, ...prev.workflows],
          activities: appendActivity(prev, {
            type: 'workflow',
            title: `نسخه ${nextWf.version} از Workflow ذخیره شد`,
            description: workflow.name,
            campaignId: workflow.campaignId,
          }),
        };
      });
      pushToast({ title: 'Workflow ذخیره شد', tone: 'success' });
    },
    [pushToast]
  );

  const recordWorkflowExecution = useCallback((execution: WorkflowExecution) => {
    setState((prev) => ({
      ...prev,
      executions: [execution, ...prev.executions.filter((e) => e.id !== execution.id).slice(0, 19)],
      activities: appendActivity(prev, {
        type: 'workflow',
        title: 'اجرای آزمایشی Workflow انجام شد',
        description: `وضعیت اجرا: ${execution.status} · ${execution.steps.length} مرحله ثبت شد`,
        campaignId: execution.campaignId,
        companyId: execution.companyId,
      }),
    }));
  }, []);

  const addCompany = useCallback(
    (
      companyInput: Omit<Company, 'id' | 'createdAt' | 'lastActivityAt' | 'domain'>,
      contactInput?: Omit<Contact, 'id' | 'companyId' | 'createdAt'>,
      allowForceMerge = false
    ): { ok: true; companyId: string } | { ok: false; matchedCompany: Company; matchedBy: string[] } => {
      const check = checkDuplicateCompany(state.companies, {
        website: companyInput.website,
        phone: companyInput.phone,
        email: companyInput.email,
      });

      if (check.isDuplicate && check.matchedCompany && !allowForceMerge) {
        return {
          ok: false,
          matchedCompany: check.matchedCompany,
          matchedBy: check.matchedBy,
        };
      }

      const now = new Date().toISOString();
      if (check.isDuplicate && check.matchedCompany && allowForceMerge) {
        const matched = check.matchedCompany;
        const targetId = matched.id;
        setState((prev) => ({
          ...prev,
          companies: prev.companies.map((c) =>
            c.id === targetId
              ? {
                  ...c,
                  notes: companyInput.description
                    ? [...c.notes, `ادغام اطلاعات جدید: ${companyInput.description}`]
                    : c.notes,
                  lastActivityAt: now,
                }
              : c
          ),
          contacts: contactInput
            ? [
                {
                  ...contactInput,
                  id: uid('cnt'),
                  companyId: targetId,
                  createdAt: now,
                },
                ...prev.contacts,
              ]
            : prev.contacts,
          activities: appendActivity(prev, {
            type: 'prospect',
            title: `ادغام اطلاعات روی پروفایل «${matched.name}»`,
            description: 'جلوگیری از ایجاد رکورد تکراری با تطبیق شناسه یکتا',
            companyId: targetId,
          }),
        }));
        pushToast({ title: 'اطلاعات در رکورد موجود ادغام شد', tone: 'info' });
        return { ok: true, companyId: targetId };
      }

      const newId = uid('comp');
      const newCompany: Company = {
        ...companyInput,
        id: newId,
        domain: normalizeDomain(companyInput.website),
        phone: normalizePhone(companyInput.phone),
        createdAt: now,
        lastActivityAt: now,
      };
      const newContact: Contact | null = contactInput
        ? {
            ...contactInput,
            id: uid('cnt'),
            companyId: newId,
            createdAt: now,
          }
        : null;

      setState((prev) => ({
        ...prev,
        companies: [newCompany, ...prev.companies],
        contacts: newContact ? [newContact, ...prev.contacts] : prev.contacts,
        analyticsEvents: [
          ...prev.analyticsEvents,
          { id: uid('ae'), type: 'company_discovered', companyId: newId, date: now.slice(0, 10) },
        ],
        activities: appendActivity(prev, {
          type: 'prospect',
          title: `شرکت جدید «${newCompany.name}» ثبت شد`,
          description: `${newCompany.industry} · ${newCompany.city}`,
          companyId: newId,
        }),
      }));
      pushToast({ title: 'شرکت جدید به مخزن مرکزی اضافه شد', tone: 'success' });
      return { ok: true, companyId: newId };
    },
    [state.companies, pushToast]
  );

  const addProductMatch = useCallback((match: ProductMatch) => {
    setState((prev) => ({
      ...prev,
      productMatches: [
        match,
        ...prev.productMatches.filter(
          (m) => !(m.companyId === match.companyId && m.productId === match.productId)
        ),
      ],
    }));
  }, []);

  const enrollCompanyInCampaign = useCallback(
    (campaignId: string, companyId: string, contactId?: string) => {
      setState((prev) => {
        const exists = prev.enrollments.some(
          (e) => e.campaignId === campaignId && e.companyId === companyId
        );
        if (exists) return prev;
        const camp = prev.campaigns.find((c) => c.id === campaignId);
        const comp = prev.companies.find((c) => c.id === companyId);
        const match = prev.productMatches.find(
          (m) => m.companyId === companyId && m.productId === camp?.productId
        );
        const now = new Date().toISOString();
        const enrollment: CampaignEnrollment = {
          id: uid('enr'),
          campaignId,
          companyId,
          contactId,
          funnelStage: 'entered_campaign',
          currentNodeId: prev.workflows.find((w) => w.campaignId === campaignId)?.nodes[0]?.id ?? 'start',
          status: 'active',
          fitScore: match?.fitScore ?? 70,
          lastTouchAt: now,
          attempts: 0,
          enrolledAt: now,
        };
        return {
          ...prev,
          enrollments: [enrollment, ...prev.enrollments],
          activities: appendActivity(prev, {
            type: 'campaign',
            title: `«${comp?.name ?? 'مخاطب'}» وارد کمپین «${camp?.name ?? ''}» شد`,
            description: `امتیاز تناسب ثبت‌شده: ${enrollment.fitScore}/100`,
            campaignId,
            companyId,
          }),
        };
      });
      pushToast({ title: 'مخاطب وارد کمپین شد', tone: 'success' });
    },
    [pushToast]
  );

  const updateEnrollmentStage = useCallback(
    (enrollmentId: string, stage: CampaignEnrollment['funnelStage']) => {
      setState((prev) => ({
        ...prev,
        enrollments: prev.enrollments.map((e) =>
          e.id === enrollmentId ? { ...e, funnelStage: stage, lastTouchAt: new Date().toISOString() } : e
        ),
      }));
      pushToast({ title: 'مرحله قیف بازاریابی به‌روزرسانی شد', tone: 'info' });
    },
    [pushToast]
  );

  const addCompanyNote = useCallback(
    (companyId: string, note: string) => {
      if (!note.trim()) return;
      setState((prev) => ({
        ...prev,
        companies: prev.companies.map((c) =>
          c.id === companyId
            ? { ...c, notes: [note.trim(), ...c.notes], lastActivityAt: new Date().toISOString() }
            : c
        ),
      }));
      pushToast({ title: 'یادداشت ثبت شد', tone: 'success' });
    },
    [pushToast]
  );

  const toggleDoNotContact = useCallback(
    (contactId: string) => {
      setState((prev) => {
        const contact = prev.contacts.find((c) => c.id === contactId);
        const nextVal = !(contact?.doNotContact ?? false);
        return {
          ...prev,
          contacts: prev.contacts.map((c) =>
            c.id === contactId ? { ...c, doNotContact: nextVal } : c
          ),
          activities: appendActivity(prev, {
            type: 'prospect',
            title: nextVal
              ? `قانون منع تماس (Do Not Contact) برای «${contact?.name ?? ''}» فعال شد`
              : `قانون منع تماس برای «${contact?.name ?? ''}» لغو شد`,
            description: 'این قاعده به‌صورت سراسری توسط تمام Agentها رعایت می‌شود.',
            companyId: contact?.companyId,
          }),
        };
      });
      pushToast({ title: 'وضعیت اجازه تماس به‌روزرسانی شد', tone: 'warning' });
    },
    [pushToast]
  );

  const runDiscoverySimulation = useCallback(
    (campaignId: string): number => {
      const camp = state.campaigns.find((c) => c.id === campaignId);
      if (!camp) return 0;
      const samples =
        camp.productId === 'prod-minakari'
          ? [
              {
                name: 'گالری فیروزه اصفهان (دمو کشف‌شده)',
                website: 'https://firoozeh-art-demo.ir',
                phone: '03132219988',
                email: 'hi@firoozeh-art-demo.ir',
                industry: 'گالری‌های هنری',
                city: 'اصفهان',
              },
              {
                name: 'بوتیک هدیه ترمه (دمو کشف‌شده)',
                website: 'https://termehgift-demo.ir',
                phone: '02188991144',
                email: 'buy@termehgift-demo.ir',
                industry: 'فروشگاه هدیه',
                city: 'تهران',
              },
            ]
          : [
              {
                name: 'فروشگاه آنلاین سپهرشاپ (دمو کشف‌شده)',
                website: 'https://sepehrshop-demo.ir',
                phone: '02177664421',
                email: 'ops@sepehrshop-demo.ir',
                industry: 'تجارت الکترونیک',
                city: 'تهران',
              },
              {
                name: 'مارکت لوازم ورزشی آلفا (دمو کشف‌شده)',
                website: 'https://alfasport-demo.ir',
                phone: '02634419900',
                email: 'support@alfasport-demo.ir',
                industry: 'تجارت الکترونیک',
                city: 'کرج',
              },
            ];

      let added = 0;
      const now = new Date().toISOString();
      setState((prev) => {
        const nextCompanies = [...prev.companies];
        const nextMatches = [...prev.productMatches];
        const nextEnrollments = [...prev.enrollments];
        for (const s of samples) {
          const dup = checkDuplicateCompany(nextCompanies, {
            website: s.website,
            phone: s.phone,
            email: s.email,
          });
          if (dup.isDuplicate) continue;
          added += 1;
          const id = uid('comp');
          nextCompanies.unshift({
            id,
            name: s.name,
            domain: normalizeDomain(s.website),
            website: s.website,
            phone: normalizePhone(s.phone),
            email: s.email,
            industry: s.industry,
            businessType: 'B2B',
            size: '۱۰ تا ۳۰ نفر',
            country: 'ایران',
            city: s.city,
            description: 'شرکت شناسایی‌شده از طریق اجرای شبیه‌سازی‌شده Discovery Agent.',
            channels: ['وب‌سایت', 'اینستاگرام'],
            socialProfiles: [],
            evidence: [
              {
                id: uid('ev'),
                finding: 'کشف اولیه بر اساس کلیدواژه‌های کمپین انجام شد.',
                source: 'Discovery Agent (شبیه‌سازی)',
                collectedAt: now,
                confidence: 70,
                verificationStatus: 'estimated',
              },
            ],
            notes: [],
            createdAt: now,
            lastActivityAt: now,
          });
          const score = calculateQualificationScore(
            {
              industryFit: 85,
              productRelevance: 80,
              businessActivity: 78,
              buyingSignals: 68,
              contactQuality: 60,
              decisionMakerAvailability: 55,
            },
            camp.qualificationWeights ?? DEFAULT_WEIGHTS
          );
          nextMatches.unshift({
            id: uid('pm'),
            productId: camp.productId,
            companyId: id,
            fitScore: score,
            breakdown: {
              industryFit: 85,
              productRelevance: 80,
              businessActivity: 78,
              buyingSignals: 68,
              contactQuality: 60,
              decisionMakerAvailability: 55,
            },
            qualificationStatus: determineQualificationStatus(score, camp.minQualifiedScore),
            reasons: ['هم‌راستایی صنعت و کلیدواژه‌ها با مخاطب هدف کمپین.'],
            positiveEvidence: ['وب‌سایت فعال شناسایی شد.'],
            missingEvidence: ['تصمیم‌گیرنده نهایی هنوز استخراج نشده است.'],
            recommendedOffer: camp.offer.title,
            updatedAt: now,
          });
          nextEnrollments.unshift({
            id: uid('enr'),
            campaignId: camp.id,
            companyId: id,
            funnelStage: 'discovered',
            currentNodeId: 'n-disc',
            status: 'active',
            fitScore: score,
            lastTouchAt: now,
            attempts: 0,
            enrolledAt: now,
          });
        }
        return {
          ...prev,
          companies: nextCompanies,
          productMatches: nextMatches,
          enrollments: nextEnrollments,
          activities: appendActivity(prev, {
            type: 'agent',
            title: `Discovery Agent تعداد ${added} شرکت جدید کشف کرد`,
            description: `کمپین: ${camp.name} (تکراری‌ها فیلتر شدند)`,
            campaignId: camp.id,
          }),
        };
      });
      pushToast({
        title: added > 0 ? `${added} شرکت جدید کشف و ثبت شد` : 'تمام شرکت‌های نمونه قبلاً ثبت شده بودند',
        tone: added > 0 ? 'success' : 'info',
      });
      return added;
    },
    [state.campaigns, pushToast]
  );

  const addAudience = useCallback(
    (audience: Audience) => {
      setState((prev) => ({
        ...prev,
        audiences: [audience, ...prev.audiences],
        activities: appendActivity(prev, {
          type: 'prospect',
          title: `مخاطب هدف جدید «${audience.name}» تعریف شد`,
          description: `تعداد شرکت منطبق فعلی: ${audience.matchedCompanyIds.length}`,
          productId: audience.productId,
        }),
      }));
      pushToast({ title: 'گروه مخاطبان ذخیره شد', tone: 'success' });
    },
    [pushToast]
  );

  const sendMessage = useCallback(
    (conversationId: string, text: string, channel: Conversation['channel']) => {
      if (!text.trim()) return;
      const existingConv = state.conversations.find((c) => c.id === conversationId);
      if (!existingConv) return;
      const existingContact = state.contacts.find((ct) => ct.id === existingConv.contactId);
      if (existingContact?.doNotContact) {
        pushToast({
          title: 'ارسال مسدود شد',
          description: 'این مخاطب در فهرست منع تماس (Do Not Contact) قرار دارد.',
          tone: 'error',
        });
        return;
      }
      const now = new Date().toISOString();
      setState((prev) => {
        const conv = prev.conversations.find((c) => c.id === conversationId);
        if (!conv) return prev;
        const contact = prev.contacts.find((ct) => ct.id === conv.contactId);
        if (contact?.doNotContact) return prev;
        return {
          ...prev,
          conversations: prev.conversations.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  status: 'awaiting_reply',
                  updatedAt: now,
                  messages: [
                    ...c.messages,
                    {
                      id: uid('msg'),
                      direction: 'outbound',
                      channel,
                      text: text.trim(),
                      sentAt: now,
                      deliveryStatus: 'delivered',
                      approved: true,
                    },
                  ],
                }
              : c
          ),
          analyticsEvents: [
            ...prev.analyticsEvents,
            {
              id: uid('ae'),
              type: 'message_sent',
              campaignId: conv.campaignId,
              companyId: conv.companyId,
              date: now.slice(0, 10),
            },
          ],
          activities: appendActivity(prev, {
            type: 'message',
            title: `پیام شبیه‌سازی‌شده ارسال شد (${channel})`,
            description: text.trim().slice(0, 80),
            companyId: conv.companyId,
            campaignId: conv.campaignId,
          }),
        };
      });
      pushToast({ title: 'پیام (شبیه‌سازی) ارسال شد', tone: 'success' });
    },
    [state.conversations, state.contacts, pushToast]
  );

  const simulateInboundReply = useCallback(
    (conversationId: string, intent: ReplyIntent, text: string) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const conv = prev.conversations.find((c) => c.id === conversationId);
        if (!conv) return prev;
        const isOptOut = intent === 'opt_out';
        const isDemo = intent === 'requesting_demo' || intent === 'interested';
        const nextContacts = isOptOut
          ? prev.contacts.map((ct) =>
              ct.id === conv.contactId ? { ...ct, doNotContact: true } : ct
            )
          : prev.contacts;
        const nextTasks =
          intent === 'requesting_price' || intent === 'requesting_demo'
            ? [
                {
                  id: uid('task'),
                  title:
                    intent === 'requesting_demo'
                      ? 'هماهنگی جلسه دمو بر اساس پاسخ مخاطب'
                      : 'ارسال لیست قیمت در پاسخ به پیام مخاطب',
                  description: text,
                  type: (intent === 'requesting_demo' ? 'demo' : 'quote') as TaskItem['type'],
                  companyId: conv.companyId,
                  contactId: conv.contactId,
                  campaignId: conv.campaignId,
                  dueDate: now.slice(0, 10),
                  priority: 'high' as const,
                  status: 'todo' as const,
                  assignedUser: prev.settings.ownerName,
                  createdAt: now,
                },
                ...prev.tasks,
              ]
            : prev.tasks;

        return {
          ...prev,
          contacts: nextContacts,
          tasks: nextTasks,
          conversations: prev.conversations.map((c) =>
            c.id === conversationId
              ? {
                  ...c,
                  lastIntent: intent,
                  unreadCount: c.unreadCount + 1,
                  status: isOptOut ? 'opted_out' : isDemo ? 'handed_off' : 'needs_review',
                  updatedAt: now,
                  messages: [
                    ...c.messages,
                    {
                      id: uid('msg'),
                      direction: 'inbound',
                      channel: c.channel,
                      text,
                      sentAt: now,
                      deliveryStatus: 'read',
                      replyIntent: intent,
                    },
                  ],
                }
              : c
          ),
          analyticsEvents: [
            ...prev.analyticsEvents,
            {
              id: uid('ae'),
              type: 'message_replied',
              campaignId: conv.campaignId,
              companyId: conv.companyId,
              date: now.slice(0, 10),
            },
          ],
          activities: appendActivity(prev, {
            type: 'message',
            title: isOptOut
              ? 'مخاطب انصراف داد — منع تماس فعال شد'
              : `پاسخ جدید دریافت و دسته‌بندی شد (${intent})`,
            description: text.slice(0, 80),
            companyId: conv.companyId,
            campaignId: conv.campaignId,
          }),
        };
      });
      pushToast({
        title: intent === 'opt_out' ? 'انصراف ثبت شد و ارسال‌ها متوقف شدند' : 'پاسخ شبیه‌سازی‌شده دریافت شد',
        tone: intent === 'opt_out' ? 'warning' : 'info',
      });
    },
    [pushToast]
  );

  const simulateIncomingCall = useCallback(
    (opts?: { missed?: boolean; campaignId?: string; companyId?: string; unknownCaller?: boolean }): CallRecord => {
      const camp =
        (opts?.campaignId && state.campaigns.find((c) => c.id === opts.campaignId)) ||
        state.campaigns.find((c) => c.status === 'active') ||
        state.campaigns[0];

      const company = opts?.unknownCaller
        ? undefined
        : (opts?.companyId && state.companies.find((c) => c.id === opts.companyId)) ||
          state.companies.find((c) => {
            const enr = state.enrollments.find((e) => e.campaignId === camp?.id && e.companyId === c.id);
            return Boolean(enr);
          }) ||
          state.companies[0];

      const contact = company
        ? state.contacts.find((ct) => ct.companyId === company.id)
        : undefined;

      const callerNumber = opts?.unknownCaller ? '09128807766' : contact?.phone ?? company?.phone ?? '09121112233';
      const dialedDid = opts?.unknownCaller ? '021-88001000' : camp?.dedicatedDid ?? '021-91094410';

      const attr = attributeIncomingCall(state, callerNumber, dialedDid);
      const now = new Date().toISOString();
      const call: CallRecord = {
        id: uid('call'),
        callerNumber,
        dialedDid,
        companyId: attr.company?.id,
        contactId: attr.contact?.id,
        campaignId: attr.campaign?.id,
        productId: attr.campaign?.productId,
        attributionStatus: attr.attributionStatus,
        attributionModel: attr.attributionModel,
        status: opts?.missed ? 'missed' : 'ringing',
        durationSec: 0,
        isQualified: false,
        notes: opts?.missed
          ? 'تماس ورودی ازدست‌رفته (شبیه‌سازی)'
          : 'تماس ورودی زنده در حال زنگ‌خوردن (شبیه‌سازی VoIP)',
        isSimulated: true,
        startedAt: now,
      };

      setState((prev) => {
        const nextTasks = opts?.missed
          ? [
              {
                id: uid('task'),
                title: `پیگیری تماس ازدست‌رفته ${callerNumber}`,
                description: attr.company
                  ? `تماس از طرف ${attr.company.name} روی خط ${dialedDid} بدون پاسخ ماند.`
                  : `تماس ناشناس روی خط ${dialedDid} بدون پاسخ ماند.`,
                type: 'missed_call' as const,
                companyId: attr.company?.id,
                contactId: attr.contact?.id,
                campaignId: attr.campaign?.id,
                dueDate: now.slice(0, 10),
                priority: 'high' as const,
                status: 'todo' as const,
                assignedUser: prev.settings.ownerName,
                createdAt: now,
              },
              ...prev.tasks,
            ]
          : prev.tasks;

        return {
          ...prev,
          calls: [call, ...prev.calls],
          tasks: nextTasks,
          analyticsEvents: [
            ...prev.analyticsEvents,
            {
              id: uid('ae'),
              type: opts?.missed ? 'missed_call' : 'inbound_call',
              campaignId: attr.campaign?.id,
              productId: attr.campaign?.productId,
              companyId: attr.company?.id,
              date: now.slice(0, 10),
            },
          ],
          activities: appendActivity(prev, {
            type: 'call',
            title: opts?.missed
              ? `تماس ازدست‌رفته از ${attr.company?.name ?? callerNumber}`
              : `تماس ورودی جدید از ${attr.company?.name ?? callerNumber}`,
            description:
              attr.attributionStatus === 'attributed'
                ? `انتساب به کمپین: ${attr.campaign?.name} (خط ${dialedDid})`
                : `انتساب نامشخص (Unknown Attribution) — خط ${dialedDid}`,
            companyId: attr.company?.id,
            campaignId: attr.campaign?.id,
          }),
        };
      });

      if (opts?.missed) {
        pushToast({
          title: 'تماس ازدست‌رفته ثبت شد',
          description: `وظیفه پیگیری برای ${attr.company?.name ?? callerNumber} به‌صورت خودکار ایجاد شد.`,
          tone: 'error',
        });
      } else {
        setLiveCallId(call.id);
      }

      return call;
    },
    [state, pushToast]
  );

  const dismissLiveCall = useCallback(() => {
    setLiveCallId(null);
  }, []);

  const answerLiveCall = useCallback((callId: string) => {
    setState((prev) => ({
      ...prev,
      calls: prev.calls.map((c) => (c.id === callId ? { ...c, status: 'answered' } : c)),
    }));
  }, []);

  const recordCallOutcome = useCallback(
    (
      callId: string,
      outcome: CallOutcome,
      isQualified: boolean,
      notes: string,
      createOpp = false
    ) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const target = prev.calls.find((c) => c.id === callId);
        if (!target) return prev;
        const duration = target.durationSec || 185;
        const nextCalls = prev.calls.map((c) =>
          c.id === callId
            ? {
                ...c,
                status: 'ended' as const,
                outcome,
                isQualified,
                notes: notes || c.notes,
                durationSec: duration,
                endedAt: now,
              }
            : c
        );

        let nextOpps = prev.opportunities;
        let oppCreatedTitle = '';
        if (createOpp && target.companyId) {
          const comp = prev.companies.find((co) => co.id === target.companyId);
          const prod = prev.products.find((p) => p.id === target.productId) ?? prev.products[0];
          const prodTitle = prod ? prod.name.split(' ').slice(0, 3).join(' ') : 'فرصت فروش';
          const newOpp: Opportunity = {
            id: uid('opp'),
            title: `${prodTitle} — ${comp?.name ?? target.callerNumber}`,
            companyId: target.companyId,
            contactId: target.contactId,
            productId: prod?.id ?? target.productId ?? '',
            campaignId: target.campaignId,
            sourceCallId: callId,
            stage: outcome === 'won' ? 'won' : outcome === 'demo_requested' ? 'demo_requested' : 'new_opportunity',
            value: prod?.unitPrice ?? 0,
            probability: outcome === 'won' ? 100 : outcome === 'demo_requested' ? 60 : 35,
            expectedCloseDate: new Date(Date.now() + 14 * 86400_000).toISOString().slice(0, 10),
            assignedUser: prev.settings.ownerName,
            nextAction: 'پیگیری پس از تماس ورودی',
            notes: notes || 'ایجاد شده مستقیم از پنجره تماس زنده',
            createdAt: now,
            updatedAt: now,
          };
          nextOpps = [newOpp, ...prev.opportunities];
          oppCreatedTitle = newOpp.title;
        }

        const nextAnalytics = [...prev.analyticsEvents];
        if (isQualified && !target.isQualified) {
          nextAnalytics.push({
            id: uid('ae'),
            type: 'qualified_call',
            campaignId: target.campaignId,
            productId: target.productId,
            companyId: target.companyId,
            date: now.slice(0, 10),
          });
        }

        return {
          ...prev,
          calls: nextCalls,
          opportunities: nextOpps,
          analyticsEvents: nextAnalytics,
          activities: appendActivity(prev, {
            type: 'call',
            title: `نتیجه تماس ثبت شد (${isQualified ? 'واجد شرایط' : 'غیرمرتبط'})`,
            description: oppCreatedTitle
              ? `فرصت فروش «${oppCreatedTitle}» نیز ایجاد شد.`
              : notes || `نتیجه: ${outcome}`,
            companyId: target.companyId,
            campaignId: target.campaignId,
          }),
        };
      });
      setLiveCallId(null);
      pushToast({
        title: createOpp ? 'نتیجه تماس ثبت و فرصت فروش ایجاد شد' : 'نتیجه تماس ذخیره شد',
        tone: 'success',
      });
    },
    [pushToast]
  );

  const createOpportunity = useCallback(
    (oppInput: Omit<Opportunity, 'id' | 'createdAt' | 'updatedAt'>): Opportunity => {
      const now = new Date().toISOString();
      const opp: Opportunity = { ...oppInput, id: uid('opp'), createdAt: now, updatedAt: now };
      setState((prev) => ({
        ...prev,
        opportunities: [opp, ...prev.opportunities],
        analyticsEvents: [
          ...prev.analyticsEvents,
          {
            id: uid('ae'),
            type: opp.stage === 'won' ? 'opportunity_won' : 'opportunity_created',
            campaignId: opp.campaignId,
            productId: opp.productId,
            companyId: opp.companyId,
            value: opp.value,
            date: now.slice(0, 10),
          },
        ],
        activities: appendActivity(prev, {
          type: 'opportunity',
          title: `فرصت فروش «${opp.title}» ایجاد شد`,
          description: `مبلغ تخمینی: ${opp.value.toLocaleString('fa-IR')} تومان`,
          companyId: opp.companyId,
          campaignId: opp.campaignId,
          productId: opp.productId,
        }),
      }));
      pushToast({ title: 'فرصت فروش به Sales Pipeline اضافه شد', tone: 'success' });
      return opp;
    },
    [pushToast]
  );

  const moveOpportunityStage = useCallback(
    (oppId: string, stage: OpportunityStage, lossReason?: string) => {
      const probMap: Record<OpportunityStage, number> = {
        new_opportunity: 20,
        contacted: 35,
        qualified: 50,
        demo_requested: 65,
        quote_requested: 75,
        negotiation: 85,
        won: 100,
        lost: 0,
      };
      const now = new Date().toISOString();
      setState((prev) => {
        const opp = prev.opportunities.find((o) => o.id === oppId);
        if (!opp || opp.stage === stage) return prev;
        return {
          ...prev,
          opportunities: prev.opportunities.map((o) =>
            o.id === oppId
              ? {
                  ...o,
                  stage,
                  probability: probMap[stage],
                  lossReason: stage === 'lost' ? lossReason : o.lossReason,
                  updatedAt: now,
                }
              : o
          ),
          analyticsEvents:
            stage === 'won' || stage === 'lost'
              ? [
                  ...prev.analyticsEvents,
                  {
                    id: uid('ae'),
                    type: stage === 'won' ? 'opportunity_won' : 'opportunity_lost',
                    campaignId: opp.campaignId,
                    productId: opp.productId,
                    companyId: opp.companyId,
                    value: opp.value,
                    date: now.slice(0, 10),
                  },
                ]
              : prev.analyticsEvents,
          activities: appendActivity(prev, {
            type: 'opportunity',
            title:
              stage === 'won'
                ? `فروش موفق ثبت شد: «${opp.title}»`
                : `جابه‌جایی فرصت «${opp.title}»`,
            description: `مرحله جدید: ${stage}${lossReason ? ` · دلیل: ${lossReason}` : ''}`,
            companyId: opp.companyId,
            campaignId: opp.campaignId,
            productId: opp.productId,
          }),
        };
      });
      pushToast({
        title: stage === 'won' ? 'تبریک! معامله برنده شد و درآمد به‌روزرسانی گردید' : 'مرحله فرصت فروش تغییر کرد',
        tone: stage === 'won' ? 'success' : 'info',
      });
    },
    [pushToast]
  );

  const createTask = useCallback(
    (task: Omit<TaskItem, 'id' | 'createdAt'>) => {
      const now = new Date().toISOString();
      const newTask: TaskItem = { ...task, id: uid('task'), createdAt: now };
      setState((prev) => ({
        ...prev,
        tasks: [newTask, ...prev.tasks],
        activities: appendActivity(prev, {
          type: 'task',
          title: `وظیفه جدید: «${task.title}»`,
          description: `اولویت: ${task.priority} · مسئول: ${task.assignedUser}`,
          companyId: task.companyId,
          campaignId: task.campaignId,
        }),
      }));
      pushToast({ title: 'وظیفه جدید ثبت شد', tone: 'success' });
    },
    [pushToast]
  );

  const updateTaskStatus = useCallback((taskId: string, status: TaskItem['status']) => {
    setState((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, status } : t)),
    }));
  }, []);

  const deleteTask = useCallback(
    (taskId: string) => {
      setState((prev) => ({
        ...prev,
        tasks: prev.tasks.filter((t) => t.id !== taskId),
      }));
      pushToast({ title: 'وظیفه حذف شد', tone: 'warning' });
    },
    [pushToast]
  );

  const decideApproval = useCallback(
    (id: string, status: ApprovalItem['status'], note?: string) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const apr = prev.approvals.find((a) => a.id === id);
        if (!apr) return prev;
        let nextProducts = prev.products;
        let nextCampaigns = prev.campaigns;
        let nextEnrollments = prev.enrollments;

        if (status === 'approved') {
          if (apr.type === 'product_review' && apr.productId) {
            nextProducts = prev.products.map((p) =>
              p.id === apr.productId ? { ...p, readiness: 'ready', updatedAt: now } : p
            );
          }
          if (apr.type === 'campaign_approval' && apr.campaignId) {
            nextCampaigns = prev.campaigns.map((c) =>
              c.id === apr.campaignId ? { ...c, status: 'active', updatedAt: now } : c
            );
          }
          if (apr.type === 'audience_approval' && apr.companyId && apr.campaignId) {
            nextEnrollments = prev.enrollments.map((e) =>
              e.companyId === apr.companyId && e.campaignId === apr.campaignId
                ? { ...e, funnelStage: 'approved', status: 'active', lastTouchAt: now }
                : e
            );
          }
        }

        return {
          ...prev,
          products: nextProducts,
          campaigns: nextCampaigns,
          enrollments: nextEnrollments,
          approvals: prev.approvals.map((a) =>
            a.id === id ? { ...a, status, decisionNote: note, decidedAt: now } : a
          ),
          activities: appendActivity(prev, {
            type: 'approval',
            title:
              status === 'approved'
                ? `تأیید شد: ${apr.title}`
                : status === 'rejected'
                  ? `رد شد: ${apr.title}`
                  : `درخواست اصلاح: ${apr.title}`,
            description: note || apr.requester,
            campaignId: apr.campaignId,
            productId: apr.productId,
            companyId: apr.companyId,
          }),
        };
      });
      pushToast({
        title: status === 'approved' ? 'درخواست تأیید شد' : status === 'rejected' ? 'درخواست رد شد' : 'درخواست اصلاح ثبت شد',
        tone: status === 'approved' ? 'success' : status === 'rejected' ? 'error' : 'warning',
      });
    },
    [pushToast]
  );

  const toggleAgentEnabled = useCallback(
    (agentId: string) => {
      setState((prev) => ({
        ...prev,
        agents: prev.agents.map((a) =>
          a.id === agentId
            ? { ...a, enabled: !a.enabled, status: !a.enabled ? 'idle' : 'disabled' }
            : a
        ),
      }));
      pushToast({ title: 'وضعیت فعال‌بودن Agent تغییر کرد', tone: 'info' });
    },
    [pushToast]
  );

  const triggerAgentDemoRun = useCallback(
    (agentId: string) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const agent = prev.agents.find((a) => a.id === agentId);
        if (!agent || !agent.enabled) return prev;
        const run = {
          id: uid('run'),
          agentId,
          campaignId: prev.campaigns[0]?.id,
          companyId: prev.companies[0]?.id,
          taskTitle: `اجرای آزمایشی ${agent.roleTitle}`,
          inputsSummary: 'sample_context=active_campaign',
          outputSummary: 'خروجی ساختاریافته طبق Schema تعریف‌شده تولید و اعتبارسنجی شد.',
          status: 'completed' as const,
          durationMs: 900 + Math.floor(Math.random() * 1400),
          estimatedCost: 9500,
          actionsTaken: ['اعتبارسنجی ورودی', 'بررسی مجوز ابزارها', 'ثبت خروجی'],
          createdAt: now,
        };
        return {
          ...prev,
          agents: prev.agents.map((a) =>
            a.id === agentId
              ? { ...a, usedToday: a.usedToday + 1, status: 'completed', lastRunAt: now }
              : a
          ),
          agentRuns: [run, ...prev.agentRuns],
          activities: appendActivity(prev, {
            type: 'agent',
            title: `اجرای موفق Agent: ${agent.name}`,
            description: run.outputSummary,
          }),
        };
      });
      pushToast({ title: 'اجرای آزمایشی Agent با موفقیت ثبت شد', tone: 'success' });
    },
    [pushToast]
  );

  const updateIntegration = useCallback(
    (id: string, patch: Partial<Integration>) => {
      setState((prev) => ({
        ...prev,
        integrations: prev.integrations.map((i) =>
          i.id === id ? { ...i, ...patch, lastSyncAt: new Date().toISOString() } : i
        ),
      }));
      pushToast({ title: 'تنظیمات اتصال به‌روزرسانی شد', tone: 'info' });
    },
    [pushToast]
  );

  const updateSettings = useCallback(
    (patch: Partial<SalesEngineState['settings']>) => {
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      pushToast({ title: 'تنظیمات ذخیره شد', tone: 'success' });
    },
    [pushToast]
  );

  const value = useMemo<SalesEngineContextValue>(
    () => ({
      state,
      nav,
      toasts,
      liveCallId,
      globalSearch,
      setGlobalSearch,
      navigate,
      pushToast,
      dismissToast,
      resetDemoData,
      saveProduct,
      deleteProduct,
      createCampaign,
      updateCampaignStatus,
      updateCampaign,
      saveWorkflow,
      recordWorkflowExecution,
      addCompany,
      addProductMatch,
      enrollCompanyInCampaign,
      updateEnrollmentStage,
      addCompanyNote,
      toggleDoNotContact,
      runDiscoverySimulation,
      addAudience,
      sendMessage,
      simulateInboundReply,
      simulateIncomingCall,
      dismissLiveCall,
      answerLiveCall,
      recordCallOutcome,
      createOpportunity,
      moveOpportunityStage,
      createTask,
      updateTaskStatus,
      deleteTask,
      decideApproval,
      toggleAgentEnabled,
      triggerAgentDemoRun,
      updateIntegration,
      updateSettings,
    }),
    [
      state,
      nav,
      toasts,
      liveCallId,
      globalSearch,
      navigate,
      pushToast,
      dismissToast,
      resetDemoData,
      saveProduct,
      deleteProduct,
      createCampaign,
      updateCampaignStatus,
      updateCampaign,
      saveWorkflow,
      recordWorkflowExecution,
      addCompany,
      addProductMatch,
      enrollCompanyInCampaign,
      updateEnrollmentStage,
      addCompanyNote,
      toggleDoNotContact,
      runDiscoverySimulation,
      addAudience,
      sendMessage,
      simulateInboundReply,
      simulateIncomingCall,
      dismissLiveCall,
      answerLiveCall,
      recordCallOutcome,
      createOpportunity,
      moveOpportunityStage,
      createTask,
      updateTaskStatus,
      deleteTask,
      decideApproval,
      toggleAgentEnabled,
      triggerAgentDemoRun,
      updateIntegration,
      updateSettings,
    ]
  );

  return <SalesEngineContext.Provider value={value}>{children}</SalesEngineContext.Provider>;
}

export function useSalesEngine(): SalesEngineContextValue {
  const ctx = useContext(SalesEngineContext);
  if (!ctx) throw new Error('useSalesEngine must be used inside SalesEngineProvider');
  return ctx;
}

// Helper export for re-using default weights safely in components
export type { Agent };
