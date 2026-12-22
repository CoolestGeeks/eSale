import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  ActivityEvent,
  Agent,
  ApplicationMode,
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
  TrackingNumber,
  WorkflowDefinition,
  WorkflowEdgeModel,
  WorkflowExecution,
  WorkflowNodeModel,
  WorkflowVersion,
} from '../domain/models';
import {
  checkDuplicateCompany,
  checkDuplicateContact,
  getWorkflowVersionForEditing,
  normalizeDomain,
  normalizePhone,
  publishWorkflowVersion as publishWfVersionPure,
  saveWorkflowDraft as saveWfDraftPure,
} from '../domain/logic';
import { formatMoney } from '../domain/formatters';
import { DEFAULT_CURRENCY } from '../domain/money';
import { resolveApplicationMode } from '../api/clientConfig';
import { createSalesEngineRepository, type MockRepository } from '../repositories';
import {
  buildDiscoverySimulation,
  buildSimulatedAgentRun,
  buildSimulatedInboundReplyMessage,
  buildSimulatedIncomingCall,
  DemoOperationBlockedError,
} from '../services/demoOperations';
import {
  loadLocalNavigation,
  loadLocalPreferences,
  saveLocalNavigation,
  saveLocalPreferences,
  type LocalUiPreferences,
  type NavigationContext,
} from './localPreferences';

export type { NavigationContext, LocalUiPreferences };

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  tone: 'success' | 'warning' | 'error' | 'info';
}

interface SalesEngineContextValue {
  state: SalesEngineState;
  nav: NavigationContext;
  appMode: ApplicationMode;
  repositorySource: 'mock' | 'api';
  localPrefs: LocalUiPreferences;
  toasts: ToastItem[];
  liveCallId: string | null;
  globalSearch: string;
  setGlobalSearch: (q: string) => void;
  navigate: (next: Partial<NavigationContext> & { page: PageId }) => void;
  updateLocalPrefs: (patch: Partial<LocalUiPreferences>) => void;
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
  resetDemoData: () => void;

  // Products
  saveProduct: (product: Product) => void;
  deleteProduct: (id: string) => void;

  // Campaigns & Versioned Workflows
  createCampaign: (
    campaign: Campaign,
    initialWorkflow: {
      definition: WorkflowDefinition;
      initialVersion: WorkflowVersion;
    },
    initialTrackingNumbers?: TrackingNumber[]
  ) => void;
  updateCampaignStatus: (id: string, status: Campaign['status']) => void;
  updateCampaign: (campaign: Campaign) => void;
  saveWorkflowDraft: (
    workflowId: string,
    nodes: WorkflowNodeModel[],
    edges: WorkflowEdgeModel[],
    changeSummary?: string
  ) => WorkflowVersion | null;
  publishWorkflowVersion: (
    workflowId: string,
    versionId?: string,
    changeSummary?: string
  ) => WorkflowVersion | null;
  updateWorkflowStatus: (workflowId: string, status: WorkflowDefinition['status']) => void;
  recordWorkflowExecution: (execution: WorkflowExecution) => void;

  // Prospects, Unified B2B/B2C Contacts & Deduplication
  addCompany: (
    company: Omit<Company, 'id' | 'createdAt' | 'lastActivityAt' | 'domain'>,
    contact?: Omit<Contact, 'id' | 'companyId' | 'createdAt'>,
    allowForceMerge?: boolean
  ) => { ok: true; companyId: string } | { ok: false; matchedCompany: Company; matchedBy: string[] };
  addIndividualContact: (
    contact: Omit<Contact, 'id' | 'companyId' | 'createdAt'>
  ) => { ok: true; contactId: string } | { ok: false; matchedContact: Contact; matchedBy: string[] };
  addProductMatch: (match: ProductMatch) => void;
  enrollCompanyInCampaign: (campaignId: string, companyId: string, contactId?: string | null) => void;
  enrollIndividualInCampaign: (campaignId: string, contactId: string) => void;
  updateEnrollmentStage: (enrollmentId: string, stage: CampaignEnrollment['funnelStage']) => void;
  addCompanyNote: (companyId: string, note: string) => void;
  toggleDoNotContact: (contactId: string) => void;
  addAudience: (audience: Audience) => void;

  // Conversations
  sendMessage: (conversationId: string, text: string, channel: Conversation['channel']) => void;

  // Live Call Overlay & Outcomes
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
  updateIntegration: (id: string, patch: Partial<Integration>) => void;
  updateSettings: (patch: Partial<SalesEngineState['settings']>) => void;

  // Isolated Demo-only Simulated Operations (blocked in production mode)
  runDiscoverySimulation: (campaignId: string) => number;
  simulateInboundReply: (conversationId: string, intent: ReplyIntent, text: string) => void;
  simulateIncomingCall: (opts?: {
    missed?: boolean;
    campaignId?: string;
    companyId?: string;
    contactId?: string;
    unknownCaller?: boolean;
  }) => CallRecord | null;
  triggerAgentDemoRun: (agentId: string) => void;
}

const SalesEngineContext = createContext<SalesEngineContextValue | null>(null);

function uid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function SalesEngineProvider({
  children,
  initialMode,
}: {
  children: React.ReactNode;
  initialMode?: ApplicationMode;
}) {
  const appMode = useMemo(() => resolveApplicationMode(initialMode), [initialMode]);
  const repoRef = useRef<MockRepository | null>(null);
  if (!repoRef.current) {
    repoRef.current = createSalesEngineRepository({
      mode: appMode,
      backend: 'mock',
    }) as MockRepository;
  }

  const [state, setState] = useState<SalesEngineState>(() => repoRef.current!.loadState());
  const [nav, setNav] = useState<NavigationContext>(loadLocalNavigation);
  const [localPrefs, setLocalPrefs] = useState<LocalUiPreferences>(loadLocalPreferences);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [liveCallId, setLiveCallId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');

  useEffect(() => {
    repoRef.current?.saveState(state);
  }, [state]);

  useEffect(() => {
    saveLocalNavigation(nav);
  }, [nav]);

  useEffect(() => {
    saveLocalPreferences(localPrefs);
  }, [localPrefs]);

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

  const handleBlockedDemoOp = useCallback(
    (err: unknown) => {
      if (err instanceof DemoOperationBlockedError) {
        pushToast({
          title: 'عملیات شبیه‌سازی مسدود شد',
          description: 'در حالت Production اجرای سناریوهای دمو مجاز نیست.',
          tone: 'error',
        });
        return;
      }
      throw err;
    },
    [pushToast]
  );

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
      selectedProductId:
        next.selectedProductId !== undefined
          ? next.selectedProductId
          : prev.page === next.page
            ? prev.selectedProductId
            : null,
      selectedCampaignId:
        next.selectedCampaignId !== undefined
          ? next.selectedCampaignId
          : prev.page === next.page
            ? prev.selectedCampaignId
            : null,
      selectedCompanyId:
        next.selectedCompanyId !== undefined
          ? next.selectedCompanyId
          : prev.page === next.page
            ? prev.selectedCompanyId
            : null,
      openWizardForProductId: next.openWizardForProductId ?? null,
      campaignDetailTab: next.campaignDetailTab ?? null,
    }));
  }, []);

  const updateLocalPrefs = useCallback((patch: Partial<LocalUiPreferences>) => {
    setLocalPrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetDemoData = useCallback(() => {
    if (appMode !== 'demo') {
      pushToast({
        title: 'بازنشانی دمو در حالت Production مجاز نیست',
        tone: 'error',
      });
      return;
    }
    const fresh = repoRef.current!.resetState();
    setState(fresh);
    setLiveCallId(null);
    pushToast({
      title: 'داده‌های دمو بازنشانی شد',
      description: 'تمام محصولات، کمپین‌ها، تماس‌ها و فرصت‌ها به حالت اولیه برگشتند.',
      tone: 'info',
    });
  }, [appMode, pushToast]);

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
            description: 'حذف از مخزن محصولات',
          }),
        };
      });
      pushToast({ title: 'محصول حذف شد', tone: 'warning' });
    },
    [pushToast]
  );

  const createCampaign = useCallback(
    (
      campaign: Campaign,
      initialWorkflow: { definition: WorkflowDefinition; initialVersion: WorkflowVersion },
      initialTrackingNumbers: TrackingNumber[] = []
    ) => {
      const didLabel = initialTrackingNumbers[0]?.number ?? '—';
      setState((prev) => ({
        ...prev,
        campaigns: [campaign, ...prev.campaigns],
        trackingNumbers: [...initialTrackingNumbers, ...prev.trackingNumbers],
        workflowDefinitions: [initialWorkflow.definition, ...prev.workflowDefinitions],
        workflowVersions: [initialWorkflow.initialVersion, ...prev.workflowVersions],
        activities: appendActivity(prev, {
          type: 'campaign',
          title: `کمپین جدید «${campaign.name}» ایجاد شد`,
          description: `شماره ردیابی تماس: ${didLabel}`,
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

  const saveWorkflowDraft = useCallback(
    (
      workflowId: string,
      nodes: WorkflowNodeModel[],
      edges: WorkflowEdgeModel[],
      changeSummary?: string
    ): WorkflowVersion | null => {
      let saved: WorkflowVersion | null = null;
      setState((prev) => {
        const result = saveWfDraftPure(
          prev.workflowDefinitions,
          prev.workflowVersions,
          workflowId,
          nodes,
          edges,
          { changeSummary }
        );
        saved = result.savedVersion;
        const def = result.definitions.find((d) => d.id === workflowId);
        return {
          ...prev,
          workflowDefinitions: result.definitions,
          workflowVersions: result.versions,
          activities: appendActivity(prev, {
            type: 'workflow',
            title: `پیش‌نویس نسخه ${result.savedVersion.versionNumber} ذخیره شد`,
            description: def?.name ?? workflowId,
            campaignId: def?.campaignId ?? null,
          }),
        };
      });
      pushToast({
        title: 'پیش‌نویس Workflow ذخیره شد',
        description: 'نسخه‌های منتشرشده بدون تغییر باقی ماندند.',
        tone: 'success',
      });
      return saved;
    },
    [pushToast]
  );

  const publishWorkflowVersion = useCallback(
    (workflowId: string, versionId?: string, changeSummary?: string): WorkflowVersion | null => {
      let published: WorkflowVersion | null = null;
      try {
        setState((prev) => {
          const result = publishWfVersionPure(
            prev.workflowDefinitions,
            prev.workflowVersions,
            workflowId,
            versionId,
            { changeSummary }
          );
          published = result.publishedVersion;
          const def = result.definitions.find((d) => d.id === workflowId);
          return {
            ...prev,
            workflowDefinitions: result.definitions,
            workflowVersions: result.versions,
            activities: appendActivity(prev, {
              type: 'workflow',
              title: `نسخه ${result.publishedVersion.versionNumber} از Workflow منتشر شد`,
              description: `${def?.name ?? workflowId} (تغییرناپذیر)`,
              campaignId: def?.campaignId ?? null,
            }),
          };
        });
        pushToast({
          title: 'نسخه جدید Workflow منتشر شد',
          description: 'این نسخه قفل و تغییرناپذیر است.',
          tone: 'success',
        });
      } catch (err) {
        pushToast({
          title: 'انتشار نسخه انجام نشد',
          description: err instanceof Error ? err.message : 'نسخه پیش‌نویس معتبری یافت نشد.',
          tone: 'warning',
        });
      }
      return published;
    },
    [pushToast]
  );

  const updateWorkflowStatus = useCallback(
    (workflowId: string, status: WorkflowDefinition['status']) => {
      setState((prev) => ({
        ...prev,
        workflowDefinitions: prev.workflowDefinitions.map((d) =>
          d.id === workflowId ? { ...d, status, updatedAt: new Date().toISOString() } : d
        ),
      }));
    },
    []
  );

  const recordWorkflowExecution = useCallback((execution: WorkflowExecution) => {
    setState((prev) => ({
      ...prev,
      executions: [execution, ...prev.executions.filter((e) => e.id !== execution.id).slice(0, 19)],
      activities: appendActivity(prev, {
        type: 'workflow',
        title: 'اجرای آزمایشی Workflow انجام شد',
        description: `وضعیت اجرا: ${execution.status} · ${execution.steps.length} مرحله (نسخه ${execution.workflowVersionId})`,
        campaignId: execution.campaignId,
        companyId: execution.companyId,
        contactId: execution.contactId,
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

  const addIndividualContact = useCallback(
    (
      contactInput: Omit<Contact, 'id' | 'companyId' | 'createdAt'>
    ): { ok: true; contactId: string } | { ok: false; matchedContact: Contact; matchedBy: string[] } => {
      const check = checkDuplicateContact(state.contacts, {
        phone: contactInput.phone,
        email: contactInput.email,
      });
      if (check.isDuplicate && check.matchedContact) {
        return { ok: false, matchedContact: check.matchedContact, matchedBy: check.matchedBy };
      }
      const now = new Date().toISOString();
      const contact: Contact = {
        ...contactInput,
        id: uid('cnt'),
        companyId: null,
        phone: normalizePhone(contactInput.phone),
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        contacts: [contact, ...prev.contacts],
        activities: appendActivity(prev, {
          type: 'prospect',
          title: `مشتری فردی (B2C) «${contact.name}» ثبت شد`,
          description: contact.interest ?? contact.city ?? 'مستقل از شرکت',
          contactId: contact.id,
        }),
      }));
      pushToast({ title: 'مشتری فردی جدید ثبت شد', tone: 'success' });
      return { ok: true, contactId: contact.id };
    },
    [state.contacts, pushToast]
  );

  const addProductMatch = useCallback((match: ProductMatch) => {
    setState((prev) => ({
      ...prev,
      productMatches: [
        match,
        ...prev.productMatches.filter(
          (m) =>
            !(
              m.productId === match.productId &&
              m.targetType === match.targetType &&
              m.companyId === match.companyId &&
              m.contactId === match.contactId
            )
        ),
      ],
    }));
  }, []);

  const enrollCompanyInCampaign = useCallback(
    (campaignId: string, companyId: string, contactId?: string | null) => {
      setState((prev) => {
        const exists = prev.enrollments.some(
          (e) => e.campaignId === campaignId && e.targetType === 'company' && e.companyId === companyId
        );
        if (exists) return prev;
        const camp = prev.campaigns.find((c) => c.id === campaignId);
        const comp = prev.companies.find((c) => c.id === companyId);
        const match = prev.productMatches.find(
          (m) => m.targetType === 'company' && m.companyId === companyId && m.productId === camp?.productId
        );
        const wfDef = prev.workflowDefinitions.find((w) => w.campaignId === campaignId);
        const wfVer = wfDef ? getWorkflowVersionForEditing(wfDef, prev.workflowVersions) : null;
        const now = new Date().toISOString();
        const enrollment: CampaignEnrollment = {
          id: uid('enr'),
          campaignId,
          targetType: 'company',
          companyId,
          contactId: contactId ?? null,
          funnelStage: 'entered_campaign',
          currentNodeId: wfVer?.nodes[0]?.id ?? 'start',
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
            contactId: contactId ?? null,
          }),
        };
      });
      pushToast({ title: 'شرکت وارد کمپین شد', tone: 'success' });
    },
    [pushToast]
  );

  const enrollIndividualInCampaign = useCallback(
    (campaignId: string, contactId: string) => {
      setState((prev) => {
        const exists = prev.enrollments.some(
          (e) =>
            e.campaignId === campaignId &&
            e.targetType === 'individual' &&
            e.contactId === contactId
        );
        if (exists) return prev;
        const camp = prev.campaigns.find((c) => c.id === campaignId);
        const contact = prev.contacts.find((ct) => ct.id === contactId && ct.companyId === null);
        if (!contact) return prev;
        const match = prev.productMatches.find(
          (m) => m.targetType === 'individual' && m.contactId === contactId && m.productId === camp?.productId
        );
        const wfDef = prev.workflowDefinitions.find((w) => w.campaignId === campaignId);
        const wfVer = wfDef ? getWorkflowVersionForEditing(wfDef, prev.workflowVersions) : null;
        const now = new Date().toISOString();
        const enrollment: CampaignEnrollment = {
          id: uid('enr'),
          campaignId,
          targetType: 'individual',
          companyId: null,
          contactId,
          funnelStage: 'entered_campaign',
          currentNodeId: wfVer?.nodes[0]?.id ?? 'start',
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
            title: `مشتری فردی «${contact.name}» وارد کمپین «${camp?.name ?? ''}» شد`,
            description: `امتیاز تناسب ثبت‌شده: ${enrollment.fitScore}/100`,
            campaignId,
            contactId,
          }),
        };
      });
      pushToast({ title: 'مشتری فردی وارد کمپین شد', tone: 'success' });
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
            companyId: contact?.companyId ?? null,
            contactId,
          }),
        };
      });
      pushToast({ title: 'وضعیت اجازه تماس به‌روزرسانی شد', tone: 'warning' });
    },
    [pushToast]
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
      const idempotencyKey = uid('idem');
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
                      providerMessageId: null,
                      providerConversationId: null,
                      idempotencyKey,
                      direction: 'outbound',
                      channel,
                      text: text.trim(),
                      sentAt: now,
                      receivedAt: null,
                      deliveryStatus: 'delivered',
                      errorCode: null,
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
              contactId: conv.contactId,
              date: now.slice(0, 10),
            },
          ],
          activities: appendActivity(prev, {
            type: 'message',
            title: `پیام ارسال شد (${channel})`,
            description: text.trim().slice(0, 80),
            companyId: conv.companyId,
            contactId: conv.contactId,
            campaignId: conv.campaignId,
          }),
        };
      });
      pushToast({ title: 'پیام (شبیه‌سازی) ارسال شد', tone: 'success' });
    },
    [state.conversations, state.contacts, pushToast]
  );

  const dismissLiveCall = useCallback(() => {
    setLiveCallId(null);
  }, []);

  const answerLiveCall = useCallback((callId: string) => {
    const now = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      calls: prev.calls.map((c) =>
        c.id === callId ? { ...c, status: 'answered', answeredAt: now } : c
      ),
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
                hangupCause: 'NORMAL_CLEARING',
              }
            : c
        );

        let nextOpps = prev.opportunities;
        let oppCreatedTitle = '';
        const hasValidTarget = Boolean(target.companyId || target.contactId);
        if (createOpp && hasValidTarget) {
          const comp = target.companyId
            ? prev.companies.find((co) => co.id === target.companyId)
            : undefined;
          const contact = target.contactId
            ? prev.contacts.find((ct) => ct.id === target.contactId)
            : undefined;
          const prod = prev.products.find((p) => p.id === target.productId) ?? prev.products[0];
          const prodTitle = prod ? prod.name.split(' ').slice(0, 3).join(' ') : 'فرصت فروش';
          const isCompanyTarget = Boolean(target.companyId);
          if (prod) {
            const newOpp: Opportunity = {
              id: uid('opp'),
              title: `${prodTitle} — ${comp?.name ?? contact?.name ?? target.sourceNumber}`,
              targetType: isCompanyTarget ? 'company' : 'individual',
              companyId: isCompanyTarget ? (target.companyId ?? null) : null,
              contactId: target.contactId ?? null,
              productId: prod.id,
              campaignId: target.campaignId ?? null,
              sourceCallId: callId,
              stage:
                outcome === 'won'
                  ? 'won'
                  : outcome === 'demo_requested'
                    ? 'demo_requested'
                    : 'new_opportunity',
              value: { ...prod.unitPrice },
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
        }

        const nextAnalytics = [...prev.analyticsEvents];
        if (isQualified && !target.isQualified) {
          nextAnalytics.push({
            id: uid('ae'),
            type: 'qualified_call',
            campaignId: target.campaignId ?? null,
            productId: target.productId ?? null,
            companyId: target.companyId ?? null,
            contactId: target.contactId ?? null,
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
            companyId: target.companyId ?? null,
            contactId: target.contactId ?? null,
            campaignId: target.campaignId ?? null,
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
      const opp: Opportunity = {
        ...oppInput,
        id: uid('opp'),
        createdAt: now,
        updatedAt: now,
      };
      setState((prev) => ({
        ...prev,
        opportunities: [opp, ...prev.opportunities],
        analyticsEvents: [
          ...prev.analyticsEvents,
          {
            id: uid('ae'),
            type: opp.stage === 'won' ? 'opportunity_won' : 'opportunity_created',
            campaignId: opp.campaignId ?? null,
            productId: opp.productId,
            companyId: opp.companyId,
            contactId: opp.contactId,
            value: opp.value,
            date: now.slice(0, 10),
          },
        ],
        activities: appendActivity(prev, {
          type: 'opportunity',
          title: `فرصت فروش «${opp.title}» ایجاد شد`,
          description: `مبلغ تخمینی: ${formatMoney(opp.value)}`,
          companyId: opp.companyId,
          contactId: opp.contactId,
          campaignId: opp.campaignId ?? null,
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
                    campaignId: opp.campaignId ?? null,
                    productId: opp.productId,
                    companyId: opp.companyId,
                    contactId: opp.contactId,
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
            contactId: opp.contactId,
            campaignId: opp.campaignId ?? null,
            productId: opp.productId,
          }),
        };
      });
      pushToast({
        title:
          stage === 'won'
            ? 'تبریک! معامله برنده شد و درآمد به‌روزرسانی گردید'
            : 'مرحله فرصت فروش تغییر کرد',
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
          companyId: task.companyId ?? null,
          contactId: task.contactId ?? null,
          campaignId: task.campaignId ?? null,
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
            campaignId: apr.campaignId ?? null,
            productId: apr.productId ?? null,
            companyId: apr.companyId ?? null,
            contactId: apr.contactId ?? null,
          }),
        };
      });
      pushToast({
        title:
          status === 'approved'
            ? 'درخواست تأیید شد'
            : status === 'rejected'
              ? 'درخواست رد شد'
              : 'درخواست اصلاح ثبت شد',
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
      if (typeof patch.demoBannerVisible === 'boolean') {
        setLocalPrefs((prev) => ({ ...prev, demoBannerVisible: patch.demoBannerVisible! }));
      }
      setState((prev) => ({
        ...prev,
        settings: { ...prev.settings, ...patch },
      }));
      pushToast({ title: 'تنظیمات ذخیره شد', tone: 'success' });
    },
    [pushToast]
  );

  /* ------------------------------------------------------------------------ */
  /* Isolated Demo-only Simulated Operations                                   */
  /* ------------------------------------------------------------------------ */

  const runDiscoverySimulation = useCallback(
    (campaignId: string): number => {
      try {
        const result = buildDiscoverySimulation(appMode, state, campaignId);
        if (!result) return 0;
        if (result.addedCount > 0) {
          setState((prev) => ({
            ...prev,
            companies: [...result.newCompanies, ...prev.companies],
            productMatches: [...result.newMatches, ...prev.productMatches],
            enrollments: [...result.newEnrollments, ...prev.enrollments],
            activities: appendActivity(prev, {
              type: 'agent',
              title: `Discovery Agent تعداد ${result.addedCount} شرکت جدید کشف کرد`,
              description: `کمپین: ${result.campaignName} (تکراری‌ها فیلتر شدند)`,
              campaignId,
            }),
          }));
        }
        pushToast({
          title:
            result.addedCount > 0
              ? `${result.addedCount} شرکت جدید کشف و ثبت شد`
              : 'تمام شرکت‌های نمونه قبلاً ثبت شده بودند',
          tone: result.addedCount > 0 ? 'success' : 'info',
        });
        return result.addedCount;
      } catch (err) {
        handleBlockedDemoOp(err);
        return 0;
      }
    },
    [appMode, state, pushToast, handleBlockedDemoOp]
  );

  const simulateInboundReply = useCallback(
    (conversationId: string, intent: ReplyIntent, text: string) => {
      try {
        const now = new Date().toISOString();
        setState((prev) => {
          const conv = prev.conversations.find((c) => c.id === conversationId);
          if (!conv) return prev;
          const msg = buildSimulatedInboundReplyMessage(appMode, conv.channel, intent, text, now);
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
                    messages: [...c.messages, msg],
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
                contactId: conv.contactId,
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
              contactId: conv.contactId,
              campaignId: conv.campaignId,
            }),
          };
        });
        pushToast({
          title:
            intent === 'opt_out'
              ? 'انصراف ثبت شد و ارسال‌ها متوقف شدند'
              : 'پاسخ شبیه‌سازی‌شده دریافت شد',
          tone: intent === 'opt_out' ? 'warning' : 'info',
        });
      } catch (err) {
        handleBlockedDemoOp(err);
      }
    },
    [appMode, pushToast, handleBlockedDemoOp]
  );

  const simulateIncomingCall = useCallback(
    (opts?: {
      missed?: boolean;
      campaignId?: string;
      companyId?: string;
      contactId?: string;
      unknownCaller?: boolean;
    }): CallRecord | null => {
      try {
        const { call, attr } = buildSimulatedIncomingCall(appMode, state, opts);
        const now = call.startedAt;

        setState((prev) => {
          const nextTasks = opts?.missed
            ? [
                {
                  id: uid('task'),
                  title: `پیگیری تماس ازدست‌رفته ${call.sourceNumber}`,
                  description: attr.company
                    ? `تماس از طرف ${attr.company.name} روی خط ${call.dialedDid} بدون پاسخ ماند.`
                    : attr.contact
                      ? `تماس از طرف ${attr.contact.name} روی خط ${call.dialedDid} بدون پاسخ ماند.`
                      : `تماس ناشناس روی خط ${call.dialedDid} بدون پاسخ ماند.`,
                  type: 'missed_call' as const,
                  companyId: attr.company?.id ?? null,
                  contactId: attr.contact?.id ?? null,
                  campaignId: attr.campaign?.id ?? null,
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
                campaignId: attr.campaign?.id ?? null,
                productId: attr.campaign?.productId ?? null,
                companyId: attr.company?.id ?? null,
                contactId: attr.contact?.id ?? null,
                date: now.slice(0, 10),
              },
            ],
            activities: appendActivity(prev, {
              type: 'call',
              title: opts?.missed
                ? `تماس ازدست‌رفته از ${attr.company?.name ?? attr.contact?.name ?? call.sourceNumber}`
                : `تماس ورودی جدید از ${attr.company?.name ?? attr.contact?.name ?? call.sourceNumber}`,
              description:
                attr.attributionStatus === 'attributed'
                  ? `انتساب به کمپین: ${attr.campaign?.name} (خط ${call.dialedDid})`
                  : `انتساب نامشخص (Unknown Attribution) — خط ${call.dialedDid}`,
              companyId: attr.company?.id ?? null,
              contactId: attr.contact?.id ?? null,
              campaignId: attr.campaign?.id ?? null,
            }),
          };
        });

        if (opts?.missed) {
          pushToast({
            title: 'تماس ازدست‌رفته ثبت شد',
            description: `وظیفه پیگیری برای ${attr.company?.name ?? attr.contact?.name ?? call.sourceNumber} به‌صورت خودکار ایجاد شد.`,
            tone: 'error',
          });
        } else {
          setLiveCallId(call.id);
        }

        return call;
      } catch (err) {
        handleBlockedDemoOp(err);
        return null;
      }
    },
    [appMode, state, pushToast, handleBlockedDemoOp]
  );

  const triggerAgentDemoRun = useCallback(
    (agentId: string) => {
      try {
        const run = buildSimulatedAgentRun(appMode, state, agentId);
        if (!run) return;
        const now = run.createdAt;
        setState((prev) => {
          const agent = prev.agents.find((a) => a.id === agentId);
          if (!agent) return prev;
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
      } catch (err) {
        handleBlockedDemoOp(err);
      }
    },
    [appMode, state, pushToast, handleBlockedDemoOp]
  );

  const value = useMemo<SalesEngineContextValue>(
    () => ({
      state,
      nav,
      appMode,
      repositorySource: repoRef.current?.source ?? 'mock',
      localPrefs,
      toasts,
      liveCallId,
      globalSearch,
      setGlobalSearch,
      navigate,
      updateLocalPrefs,
      pushToast,
      dismissToast,
      resetDemoData,
      saveProduct,
      deleteProduct,
      createCampaign,
      updateCampaignStatus,
      updateCampaign,
      saveWorkflowDraft,
      publishWorkflowVersion,
      updateWorkflowStatus,
      recordWorkflowExecution,
      addCompany,
      addIndividualContact,
      addProductMatch,
      enrollCompanyInCampaign,
      enrollIndividualInCampaign,
      updateEnrollmentStage,
      addCompanyNote,
      toggleDoNotContact,
      addAudience,
      sendMessage,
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
      updateIntegration,
      updateSettings,
      runDiscoverySimulation,
      simulateInboundReply,
      simulateIncomingCall,
      triggerAgentDemoRun,
    }),
    [
      state,
      nav,
      appMode,
      localPrefs,
      toasts,
      liveCallId,
      globalSearch,
      navigate,
      updateLocalPrefs,
      pushToast,
      dismissToast,
      resetDemoData,
      saveProduct,
      deleteProduct,
      createCampaign,
      updateCampaignStatus,
      updateCampaign,
      saveWorkflowDraft,
      publishWorkflowVersion,
      updateWorkflowStatus,
      recordWorkflowExecution,
      addCompany,
      addIndividualContact,
      addProductMatch,
      enrollCompanyInCampaign,
      enrollIndividualInCampaign,
      updateEnrollmentStage,
      addCompanyNote,
      toggleDoNotContact,
      addAudience,
      sendMessage,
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
      updateIntegration,
      updateSettings,
      runDiscoverySimulation,
      simulateInboundReply,
      simulateIncomingCall,
      triggerAgentDemoRun,
    ]
  );

  return <SalesEngineContext.Provider value={value}>{children}</SalesEngineContext.Provider>;
}

export function useSalesEngine(): SalesEngineContextValue {
  const ctx = useContext(SalesEngineContext);
  if (!ctx) throw new Error('useSalesEngine must be used inside SalesEngineProvider');
  return ctx;
}

export type { Agent };
export { DEFAULT_CURRENCY };
