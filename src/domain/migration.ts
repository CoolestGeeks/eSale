import type {
  ActivityEvent,
  Agent,
  AgentRun,
  AgentToolDefinition,
  AnalyticsEvent,
  ApprovalItem,
  Audience,
  BusinessUnit,
  CallRecord,
  Campaign,
  CampaignEnrollment,
  Company,
  Contact,
  Conversation,
  Integration,
  JsonSchemaObject,
  Message,
  Money,
  Opportunity,
  Product,
  ProductMatch,
  SalesEngineState,
  TaskItem,
  TrackingNumber,
  WorkflowConditionGroup,
  WorkflowDefinition,
  WorkflowEdgeModel,
  WorkflowExecution,
  WorkflowNodeModel,
  WorkflowVersion,
  Workspace,
} from './models';
import { createDefaultOutputSchema, normalizePhone } from './logic';
import { DEFAULT_CURRENCY } from './money';

export const SCHEMA_VERSION_V1 = 1;
export const SCHEMA_VERSION = 2;

export const LEGACY_STORAGE_KEY_V1 = 'sales_engine_state_v1';
export const STORAGE_KEY_V2 = 'sales_engine_state_v2';

export const DEFAULT_WORKSPACE_ID = 'ws-jeyhani';
export const BU_JEYHANI_ART_ID = 'bu-jeyhani-art';
export const BU_SOFTWARE_ID = 'bu-software';
export const BU_GOLD_ID = 'bu-gold';

const DEFAULT_CHANNEL_PERMISSIONS = {
  sms: 'allowed' as const,
  whatsapp: 'allowed' as const,
  telegram: 'allowed' as const,
  email: 'allowed' as const,
  call: 'allowed' as const,
};

function toNullableId(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function wrapMoney(value: unknown, currency = DEFAULT_CURRENCY): Money {
  if (value && typeof value === 'object' && 'amount' in value && 'currency' in value) {
    const rec = value as Record<string, unknown>;
    if (typeof rec.amount === 'number' && typeof rec.currency === 'string') {
      return { amount: rec.amount, currency: rec.currency.toUpperCase() };
    }
  }
  const num = typeof value === 'number' && Number.isFinite(value) ? value : 0;
  return { amount: num, currency };
}

function parseLegacySchemaString(raw: unknown, fallback: JsonSchemaObject): JsonSchemaObject {
  if (raw && typeof raw === 'object' && (raw as Record<string, unknown>).type === 'object') {
    const s = raw as JsonSchemaObject;
    if (s.properties && typeof s.properties === 'object' && Array.isArray(s.required)) {
      return s;
    }
  }
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    const cleaned = raw.replace(/([a-zA-Z0-9_]+)\s*:/g, '"$1":');
    const parsed = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const properties: JsonSchemaObject['properties'] = {};
      const required: string[] = [];
      for (const [k, v] of Object.entries(parsed)) {
        const typeStr = typeof v === 'string' ? v.toLowerCase() : 'string';
        if (typeStr.includes('number') || typeStr.includes('int')) {
          properties[k] = { type: 'number' };
        } else if (typeStr.includes('bool')) {
          properties[k] = { type: 'boolean' };
        } else if (typeStr.includes('array') || Array.isArray(v)) {
          properties[k] = { type: 'array', items: { type: 'string' } };
        } else {
          properties[k] = { type: 'string', description: typeof v === 'string' ? v : undefined };
        }
        required.push(k);
      }
      if (Object.keys(properties).length > 0) {
        return { type: 'object', properties, required, additionalProperties: false };
      }
    }
  } catch {
    // ignore free-form schema parse failures
  }
  return fallback;
}

function migrateConditionExpressionToLogic(
  expression: string,
  nodeType: WorkflowNodeModel['type'],
  threshold?: number
): WorkflowConditionGroup {
  if (nodeType === 'qualification') {
    return {
      combinator: 'all',
      rules: [
        {
          id: 'migrated-qual-score',
          field: 'prospect.fit_score',
          operator: 'gte',
          value: typeof threshold === 'number' ? threshold : 75,
        },
      ],
    };
  }
  const trimmed = (expression || '').trim();
  if (!trimmed) {
    return { combinator: 'all', rules: [] };
  }
  if (trimmed.includes('reply_received')) {
    return {
      combinator: 'all',
      rules: [{ id: 'migrated-reply', field: 'prospect.reply_received', operator: 'eq', value: true }],
    };
  }
  if (trimmed.includes('fit_score')) {
    const match = trimmed.match(/(\d+)/);
    return {
      combinator: 'all',
      rules: [
        {
          id: 'migrated-fit',
          field: 'prospect.fit_score',
          operator: 'gte',
          value: match ? Number(match[1]) : (threshold ?? 70),
        },
      ],
    };
  }
  if (trimmed.includes('interested')) {
    return {
      combinator: 'all',
      rules: [{ id: 'migrated-intent', field: 'reply.intent', operator: 'eq', value: 'interested' }],
    };
  }
  return {
    combinator: 'all',
    rules: [{ id: 'migrated-rule', field: 'prospect.qualified', operator: 'eq', value: true }],
  };
}

function inferBusinessUnitIdForProduct(product: Record<string, unknown>): string {
  const id = String(product.id ?? '');
  const category = String(product.category ?? '').toLowerCase();
  const brand = String(product.brand ?? '').toLowerCase();
  const type = String(product.type ?? '');
  if (id === 'prod-minakari' || brand.includes('جیهانی') || brand.includes('jeyhani') || category.includes('صنایع دستی') || category.includes('هنری')) {
    return BU_JEYHANI_ART_ID;
  }
  if (category.includes('طلا') || brand.includes('gold')) {
    return BU_GOLD_ID;
  }
  if (type === 'software' || type === 'digital' || id === 'prod-rasana' || id === 'prod-academy') {
    return BU_SOFTWARE_ID;
  }
  return BU_JEYHANI_ART_ID;
}

export function createDefaultWorkspacesAndUnits(now: string): {
  workspaces: Workspace[];
  businessUnits: BusinessUnit[];
} {
  return {
    workspaces: [
      {
        id: DEFAULT_WORKSPACE_ID,
        name: 'Jeyhani Art',
        slug: 'jeyhani-art',
        defaultCurrency: DEFAULT_CURRENCY,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
    ],
    businessUnits: [
      {
        id: BU_JEYHANI_ART_ID,
        workspaceId: DEFAULT_WORKSPACE_ID,
        name: 'Jeyhani Art',
        slug: 'jeyhani-art-unit',
        description: 'واحد کسب‌وکار آثار هنری و صنایع دستی برند جیهانی آرت',
        defaultCurrency: DEFAULT_CURRENCY,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: BU_SOFTWARE_ID,
        workspaceId: DEFAULT_WORKSPACE_ID,
        name: 'Software Business Unit',
        slug: 'software',
        description: 'واحد نرم‌افزارهای سازمانی، پلتفرم‌های ابری و آموزش دیجیتال',
        defaultCurrency: DEFAULT_CURRENCY,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
      {
        id: BU_GOLD_ID,
        workspaceId: DEFAULT_WORKSPACE_ID,
        name: 'Gold Products Business Unit',
        slug: 'gold-products',
        description: 'واحد محصولات و زیورآلات طلا (آماده تعریف محصول و کمپین)',
        defaultCurrency: DEFAULT_CURRENCY,
        status: 'active',
        createdAt: now,
        updatedAt: now,
      },
    ],
  };
}

function buildToolDefinitions(allowedTools: string[]): AgentToolDefinition[] {
  return allowedTools.map((toolId) => ({
    id: toolId,
    name: toolId,
    description: `ابزار تعریف‌شده برای قرارداد عامل (${toolId})`,
    permission: toolId.includes('send') || toolId.includes('execute') ? 'execute' : toolId.includes('write') || toolId.includes('create') || toolId.includes('update') ? 'write' : 'read',
    requiresApproval: toolId.includes('send') || toolId.includes('execute') || toolId.includes('outreach'),
  }));
}

export interface V1LikeState {
  schemaVersion: number;
  products: Record<string, unknown>[];
  companies: Company[];
  contacts: Record<string, unknown>[];
  individuals?: Record<string, unknown>[];
  productMatches: Record<string, unknown>[];
  audiences: Audience[];
  campaigns: Record<string, unknown>[];
  enrollments: Record<string, unknown>[];
  workflows: Record<string, unknown>[];
  executions: Record<string, unknown>[];
  agents: Record<string, unknown>[];
  agentRuns: Record<string, unknown>[];
  conversations: Record<string, unknown>[];
  calls: Record<string, unknown>[];
  opportunities: Record<string, unknown>[];
  tasks: Record<string, unknown>[];
  approvals: Record<string, unknown>[];
  activities: Record<string, unknown>[];
  integrations: Integration[];
  analyticsEvents: Record<string, unknown>[];
  settings: SalesEngineState['settings'];
}

const REQUIRED_V2_ARRAYS: (keyof SalesEngineState)[] = [
  'workspaces',
  'businessUnits',
  'products',
  'companies',
  'contacts',
  'productMatches',
  'audiences',
  'trackingNumbers',
  'campaigns',
  'enrollments',
  'workflowDefinitions',
  'workflowVersions',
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

export function isValidV2State(value: unknown): value is SalesEngineState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  if (candidate.schemaVersion !== SCHEMA_VERSION) return false;
  for (const key of REQUIRED_V2_ARRAYS) {
    if (!Array.isArray(candidate[key])) return false;
  }
  const settings = candidate.settings;
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return false;
  return typeof (settings as Record<string, unknown>).ownerName === 'string';
}

export function isV1State(value: unknown): value is V1LikeState {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.schemaVersion === SCHEMA_VERSION_V1 &&
    Array.isArray(candidate.products) &&
    Array.isArray(candidate.companies) &&
    Array.isArray(candidate.contacts) &&
    Array.isArray(candidate.campaigns) &&
    Array.isArray(candidate.workflows)
  );
}

/**
 * Pure, deterministic migration from Sales Engine schema v1 -> v2.
 * Preserves all existing demo/user records without data loss.
 */
export function migrateV1ToV2(v1: V1LikeState, now = new Date().toISOString()): SalesEngineState {
  const { workspaces, businessUnits } = createDefaultWorkspacesAndUnits(now);

  // 1. Products -> add workspaceId/businessUnitId and Money unitPrice
  const productBuMap = new Map<string, string>();
  const products: Product[] = v1.products.map((raw) => {
    const id = String(raw.id);
    const buId = inferBusinessUnitIdForProduct(raw);
    productBuMap.set(id, buId);
    const { currency: _legacyCurrency, ...rest } = raw;
    void _legacyCurrency;
    return {
      ...(rest as unknown as Omit<Product, 'workspaceId' | 'businessUnitId' | 'unitPrice'>),
      workspaceId: DEFAULT_WORKSPACE_ID,
      businessUnitId: buId,
      unitPrice: wrapMoney(raw.unitPrice, DEFAULT_CURRENCY),
    };
  });

  // 2. Unify contacts + individuals into canonical Contact[] (companyId: string | null)
  const contacts: Contact[] = v1.contacts.map((raw) => ({
    ...(raw as unknown as Omit<Contact, 'companyId'>),
    companyId: toNullableId(raw.companyId as string | null | undefined),
  }));

  const existingContactIds = new Set(contacts.map((c) => c.id));
  for (const ind of v1.individuals ?? []) {
    const id = String(ind.id);
    if (existingContactIds.has(id)) continue;
    contacts.push({
      id,
      companyId: null,
      name: String(ind.name ?? 'مخاطب فردی'),
      role: 'مشتری فردی (B2C)',
      phone: String(ind.phone ?? ''),
      email: String(ind.email ?? ''),
      city: typeof ind.city === 'string' ? ind.city : undefined,
      country: typeof ind.country === 'string' ? ind.country : undefined,
      interest: typeof ind.interest === 'string' ? ind.interest : undefined,
      source: typeof ind.source === 'string' ? ind.source : undefined,
      isDecisionMaker: true,
      permissions: { ...DEFAULT_CHANNEL_PERMISSIONS },
      doNotContact: Boolean(ind.doNotContact),
      preferredChannel: 'call',
      notes: typeof ind.interest === 'string' ? `علاقه‌مندی: ${ind.interest}` : '',
      createdAt: typeof ind.createdAt === 'string' ? ind.createdAt : now,
      updatedAt: now,
    });
    existingContactIds.add(id);
  }

  // 3. ProductMatches -> explicit targetType, companyId | null, contactId | null
  const productMatches: ProductMatch[] = v1.productMatches.map((raw) => {
    const companyId = toNullableId(raw.companyId as string | null | undefined);
    const individualId = toNullableId(raw.individualId as string | null | undefined);
    const contactId = toNullableId(raw.contactId as string | null | undefined) ?? individualId;
    const targetType = companyId ? 'company' : 'individual';
    const { individualId: _removed, ...rest } = raw;
    void _removed;
    return {
      ...(rest as unknown as Omit<ProductMatch, 'targetType' | 'companyId' | 'contactId'>),
      targetType,
      companyId: targetType === 'company' ? companyId : null,
      contactId: targetType === 'individual' ? contactId : contactId,
    };
  });

  // 4. Campaigns & TrackingNumbers extraction
  const trackingNumbers: TrackingNumber[] = [];
  const trackingByNorm = new Map<string, TrackingNumber>();
  const campaignToTrackingIds = new Map<string, string[]>();

  for (const raw of v1.campaigns) {
    const campId = String(raw.id);
    const productId = String(raw.productId ?? '');
    const buId = productBuMap.get(productId) ?? BU_JEYHANI_ART_ID;
    const did = typeof raw.dedicatedDid === 'string' ? raw.dedicatedDid.trim() : '';
    if (did) {
      const norm = normalizePhone(did);
      let existing = trackingByNorm.get(norm);
      if (!existing) {
        existing = {
          id: `tn-${campId}`,
          workspaceId: DEFAULT_WORKSPACE_ID,
          businessUnitId: buId,
          number: did,
          normalizedNumber: norm,
          label: `خط اختصاصی ${String(raw.name ?? campId)}`,
          provider: 'voip_simulated',
          campaignIds: [campId],
          status: 'active',
          createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
        };
        trackingByNorm.set(norm, existing);
        trackingNumbers.push(existing);
      } else if (!existing.campaignIds.includes(campId)) {
        existing.campaignIds.push(campId);
      }
      campaignToTrackingIds.set(campId, [existing.id]);
    } else {
      campaignToTrackingIds.set(campId, []);
    }
  }

  const campaigns: Campaign[] = v1.campaigns.map((raw) => {
    const campId = String(raw.id);
    const productId = String(raw.productId ?? '');
    const buId = productBuMap.get(productId) ?? BU_JEYHANI_ART_ID;
    const disc = (raw.discovery ?? {}) as Record<string, unknown>;
    const rawSources = Array.isArray(disc.sources) ? (disc.sources as Record<string, unknown>[]) : [];
    const kpi = (raw.kpi ?? {}) as Record<string, unknown>;
    const costs = (raw.costs ?? {}) as Record<string, unknown>;
    const { dedicatedDid: _removedDid, ...rest } = raw;
    void _removedDid;

    return {
      ...(rest as unknown as Omit<
        Campaign,
        'workspaceId' | 'businessUnitId' | 'trackingNumberIds' | 'discovery' | 'kpi' | 'costs' | 'audienceId'
      >),
      workspaceId: DEFAULT_WORKSPACE_ID,
      businessUnitId: buId,
      audienceId: toNullableId(raw.audienceId as string | null | undefined),
      trackingNumberIds: campaignToTrackingIds.get(campId) ?? [],
      discovery: {
        sources: rawSources.map((s) => ({
          id: String(s.id),
          label: String(s.label),
          enabled: Boolean(s.enabled),
          costEstimate: wrapMoney(s.costEstimate, DEFAULT_CURRENCY),
        })),
        keywords: Array.isArray(disc.keywords) ? (disc.keywords as string[]) : [],
        targetCount: typeof disc.targetCount === 'number' ? disc.targetCount : 50,
        schedule: typeof disc.schedule === 'string' ? disc.schedule : 'روزانه',
        costCap: wrapMoney(disc.costCap, DEFAULT_CURRENCY),
      },
      kpi: {
        targetQualifiedProspects: Number(kpi.targetQualifiedProspects ?? 0),
        targetInboundCalls: Number(kpi.targetInboundCalls ?? 0),
        targetQualifiedInboundCalls: Number(kpi.targetQualifiedInboundCalls ?? 0),
        targetMeetings: Number(kpi.targetMeetings ?? 0),
        targetSales: Number(kpi.targetSales ?? 0),
        targetRevenue: wrapMoney(kpi.targetRevenue, DEFAULT_CURRENCY),
        maxBudget: wrapMoney(kpi.maxBudget, DEFAULT_CURRENCY),
        maxContactsPerDay: Number(kpi.maxContactsPerDay ?? 30),
        maxAttempts: Number(kpi.maxAttempts ?? 3),
      },
      costs: {
        discovery: wrapMoney(costs.discovery, DEFAULT_CURRENCY),
        ai: wrapMoney(costs.ai, DEFAULT_CURRENCY),
        communication: wrapMoney(costs.communication, DEFAULT_CURRENCY),
      },
    };
  });

  // 5. Enrollments -> targetType, companyId | null, contactId | null
  const enrollments: CampaignEnrollment[] = v1.enrollments.map((raw) => {
    const companyId = toNullableId(raw.companyId as string | null | undefined);
    const contactId = toNullableId(raw.contactId as string | null | undefined);
    const targetType = companyId ? 'company' : 'individual';
    return {
      ...(raw as unknown as Omit<CampaignEnrollment, 'targetType' | 'companyId' | 'contactId'>),
      targetType,
      companyId: targetType === 'company' ? companyId : null,
      contactId,
    };
  });

  // 6. Workflows -> WorkflowDefinition + immutable WorkflowVersion
  const workflowDefinitions: WorkflowDefinition[] = [];
  const workflowVersions: WorkflowVersion[] = [];
  const workflowPublishedVersionMap = new Map<string, string>();

  for (const raw of v1.workflows) {
    const wfId = String(raw.id);
    const versionNumber = typeof raw.version === 'number' && raw.version > 0 ? raw.version : 1;
    const rawNodes = Array.isArray(raw.nodes) ? (raw.nodes as Record<string, unknown>[]) : [];
    const edges = Array.isArray(raw.edges) ? (raw.edges as WorkflowEdgeModel[]) : [];
    const nodes: WorkflowNodeModel[] = rawNodes.map((n) => {
      const nodeType = (n.type as WorkflowNodeModel['type']) || 'start';
      const cfg = (n.config ?? {}) as Record<string, unknown>;
      const rawCond = (cfg.conditions ?? {}) as Record<string, unknown>;
      const rawOut = (cfg.outputs ?? {}) as Record<string, unknown>;
      return {
        id: String(n.id),
        type: nodeType,
        label: String(n.label ?? ''),
        subtitle: String(n.subtitle ?? ''),
        position: (n.position as { x: number; y: number }) ?? { x: 0, y: 0 },
        config: {
          general: (cfg.general as WorkflowNodeModel['config']['general']) ?? {
            description: '',
            enabled: true,
          },
          instructions: (cfg.instructions as WorkflowNodeModel['config']['instructions']) ?? {
            prompt: '',
            variables: [],
          },
          inputs: (cfg.inputs as WorkflowNodeModel['config']['inputs']) ?? {
            requiredVariables: [],
          },
          tools: (cfg.tools as WorkflowNodeModel['config']['tools']) ?? {
            allowedTools: [],
          },
          conditions: {
            logic: migrateConditionExpressionToLogic(
              String(rawCond.expression ?? ''),
              nodeType,
              typeof rawCond.threshold === 'number' ? rawCond.threshold : undefined
            ),
            trueLabel: typeof rawCond.trueLabel === 'string' ? rawCond.trueLabel : undefined,
            falseLabel: typeof rawCond.falseLabel === 'string' ? rawCond.falseLabel : undefined,
            threshold: typeof rawCond.threshold === 'number' ? rawCond.threshold : undefined,
          },
          outputs: {
            expectedSchema: parseLegacySchemaString(
              rawOut.expectedSchema,
              createDefaultOutputSchema(nodeType)
            ),
            saveToField: typeof rawOut.saveToField === 'string' ? rawOut.saveToField : undefined,
          },
          scheduling: (cfg.scheduling as WorkflowNodeModel['config']['scheduling']) ?? {
            windowStart: '09:00',
            windowEnd: '18:00',
            maxPerDay: 40,
            requireApproval: false,
          },
          errorHandling: (cfg.errorHandling as WorkflowNodeModel['config']['errorHandling']) ?? {
            onFailure: 'pause_for_review',
            maxRetries: 2,
            fallbackNotes: '',
          },
        },
      };
    });

    const isPublished = raw.status === 'active' || raw.status === 'paused';
    const versionId = `wfv-${wfId}-v${versionNumber}`;
    const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : now;

    workflowVersions.push({
      id: versionId,
      workflowId: wfId,
      versionNumber,
      nodes,
      edges,
      status: isPublished ? 'published' : 'draft',
      createdAt: updatedAt,
      publishedAt: isPublished ? updatedAt : null,
      changeSummary: `مهاجرت از نسخه شمای v1 (نسخه ${versionNumber})`,
    });

    workflowDefinitions.push({
      id: wfId,
      campaignId: String(raw.campaignId ?? ''),
      name: String(raw.name ?? 'Workflow'),
      status: (raw.status as WorkflowDefinition['status']) ?? 'draft',
      draftVersionId: isPublished ? null : versionId,
      publishedVersionId: isPublished ? versionId : null,
      updatedAt,
    });

    workflowPublishedVersionMap.set(wfId, versionId);
  }

  // 7. WorkflowExecutions -> link to workflowDefinitionId + workflowVersionId + targetType
  const executions: WorkflowExecution[] = v1.executions.map((raw) => {
    const wfDefId = String(raw.workflowId ?? '');
    const companyId = toNullableId(raw.companyId as string | null | undefined);
    const contactId = toNullableId(raw.contactId as string | null | undefined);
    const targetType = companyId ? 'company' : 'individual';
    const { workflowId: _oldWfId, ...rest } = raw;
    void _oldWfId;
    return {
      ...(rest as unknown as Omit<
        WorkflowExecution,
        'workflowDefinitionId' | 'workflowVersionId' | 'targetType' | 'companyId' | 'contactId'
      >),
      workflowDefinitionId: wfDefId,
      workflowVersionId:
        workflowPublishedVersionMap.get(wfDefId) ?? workflowVersions[0]?.id ?? `wfv-${wfDefId}-v1`,
      targetType,
      companyId: targetType === 'company' ? companyId : null,
      contactId,
    };
  });

  // 8. Agents -> typed JSON Schema + tool definitions + runtime limits
  const agents: Agent[] = v1.agents.map((raw) => {
    const allowedTools = Array.isArray(raw.allowedTools) ? (raw.allowedTools as string[]) : [];
    const fallbackSchema: JsonSchemaObject = {
      type: 'object',
      title: `${String(raw.id ?? 'agent')}_schema`,
      properties: { payload: { type: 'string', description: 'داده ساختاریافته مهاجرت‌شده' } },
      required: ['payload'],
      additionalProperties: true,
    };
    return {
      ...(raw as unknown as Omit<
        Agent,
        'inputSchema' | 'outputSchema' | 'toolDefinitions' | 'timeoutMs' | 'maxAttempts' | 'maxTokens' | 'maxCost'
      >),
      allowedTools,
      toolDefinitions: buildToolDefinitions(allowedTools),
      inputSchema: parseLegacySchemaString(raw.inputSchema, fallbackSchema),
      outputSchema: parseLegacySchemaString(raw.outputSchema, fallbackSchema),
      timeoutMs: 30_000,
      maxAttempts: 2,
      maxTokens: 4096,
      maxCost: { amount: 50_000, currency: DEFAULT_CURRENCY },
    };
  });

  const agentRuns: AgentRun[] = v1.agentRuns.map((raw) => ({
    ...(raw as unknown as Omit<AgentRun, 'estimatedCost' | 'campaignId' | 'companyId' | 'contactId'>),
    campaignId: toNullableId(raw.campaignId as string | null | undefined),
    companyId: toNullableId(raw.companyId as string | null | undefined),
    contactId: toNullableId(raw.contactId as string | null | undefined),
    estimatedCost: wrapMoney(raw.estimatedCost, DEFAULT_CURRENCY),
  }));

  // 9. Conversations & Messages -> targetType + provider/idempotency fields
  const conversations: Conversation[] = v1.conversations.map((raw) => {
    const companyId = toNullableId(raw.companyId as string | null | undefined);
    const contactId = String(raw.contactId ?? '');
    const targetType = companyId ? 'company' : 'individual';
    const rawMsgs = Array.isArray(raw.messages) ? (raw.messages as Record<string, unknown>[]) : [];
    const messages: Message[] = rawMsgs.map((m) => ({
      ...(m as unknown as Message),
      providerMessageId: toNullableId(m.providerMessageId as string | null | undefined),
      providerConversationId: toNullableId(m.providerConversationId as string | null | undefined),
      idempotencyKey: toNullableId(m.idempotencyKey as string | null | undefined),
      receivedAt:
        m.direction === 'inbound' && typeof m.sentAt === 'string'
          ? m.sentAt
          : toNullableId(m.receivedAt as string | null | undefined),
      errorCode: toNullableId(m.errorCode as string | null | undefined),
    }));
    return {
      ...(raw as unknown as Omit<Conversation, 'targetType' | 'companyId' | 'contactId' | 'messages'>),
      targetType,
      companyId: targetType === 'company' ? companyId : null,
      contactId,
      messages,
    };
  });

  // 10. Calls -> telephony provider fields & TrackingNumber linkage
  const calls: CallRecord[] = v1.calls.map((raw) => {
    const caller = String(raw.callerNumber ?? raw.sourceNumber ?? '');
    const did = String(raw.dialedDid ?? raw.destinationNumber ?? '');
    const normDid = normalizePhone(did);
    const matchedTn = trackingByNorm.get(normDid) ?? null;
    const companyId = toNullableId(raw.companyId as string | null | undefined);
    const contactId = toNullableId(raw.contactId as string | null | undefined);
    const targetType = companyId ? 'company' : contactId ? 'individual' : null;
    const startedAt = String(raw.startedAt ?? now);
    const { callerNumber: _legacyCaller, ...rest } = raw;
    void _legacyCaller;
    return {
      ...(rest as unknown as Omit<
        CallRecord,
        | 'callDirection'
        | 'sourceNumber'
        | 'destinationNumber'
        | 'dialedDid'
        | 'trackingNumberId'
        | 'targetType'
        | 'companyId'
        | 'contactId'
        | 'campaignId'
        | 'productId'
        | 'ringStartedAt'
        | 'answeredAt'
        | 'endedAt'
        | 'hangupCause'
        | 'providerCallId'
        | 'providerEventId'
      >),
      providerCallId: null,
      providerEventId: null,
      callDirection: 'inbound',
      sourceNumber: caller,
      destinationNumber: did,
      dialedDid: did,
      trackingNumberId: matchedTn?.id ?? null,
      targetType,
      companyId,
      contactId,
      campaignId: toNullableId(raw.campaignId as string | null | undefined),
      productId: toNullableId(raw.productId as string | null | undefined),
      ringStartedAt: startedAt,
      answeredAt: raw.status === 'answered' || raw.status === 'ended' ? startedAt : null,
      endedAt: toNullableId(raw.endedAt as string | null | undefined),
      hangupCause: raw.status === 'missed' ? 'NO_ANSWER' : raw.status === 'ended' ? 'NORMAL_CLEARING' : null,
    };
  });

  // 11. Opportunities -> targetType + Money value
  const opportunities: Opportunity[] = v1.opportunities.map((raw) => {
    const companyId = toNullableId(raw.companyId as string | null | undefined);
    const contactId = toNullableId(raw.contactId as string | null | undefined);
    const targetType = companyId ? 'company' : 'individual';
    return {
      ...(raw as unknown as Omit<Opportunity, 'targetType' | 'companyId' | 'contactId' | 'value' | 'campaignId' | 'sourceCallId'>),
      targetType,
      companyId: targetType === 'company' ? companyId : null,
      contactId,
      campaignId: toNullableId(raw.campaignId as string | null | undefined),
      sourceCallId: toNullableId(raw.sourceCallId as string | null | undefined),
      value: wrapMoney(raw.value, DEFAULT_CURRENCY),
    };
  });

  // 12. Auxiliary entities (remove empty-string sentinel IDs)
  const tasks: TaskItem[] = v1.tasks.map((raw) => ({
    ...(raw as unknown as TaskItem),
    companyId: toNullableId(raw.companyId as string | null | undefined),
    contactId: toNullableId(raw.contactId as string | null | undefined),
    campaignId: toNullableId(raw.campaignId as string | null | undefined),
    opportunityId: toNullableId(raw.opportunityId as string | null | undefined),
  }));

  const approvals: ApprovalItem[] = v1.approvals.map((raw) => ({
    ...(raw as unknown as ApprovalItem),
    campaignId: toNullableId(raw.campaignId as string | null | undefined),
    productId: toNullableId(raw.productId as string | null | undefined),
    companyId: toNullableId(raw.companyId as string | null | undefined),
    contactId: toNullableId(raw.contactId as string | null | undefined),
  }));

  const activities: ActivityEvent[] = v1.activities.map((raw) => ({
    ...(raw as unknown as ActivityEvent),
    companyId: toNullableId(raw.companyId as string | null | undefined),
    contactId: toNullableId(raw.contactId as string | null | undefined),
    campaignId: toNullableId(raw.campaignId as string | null | undefined),
    productId: toNullableId(raw.productId as string | null | undefined),
  }));

  const analyticsEvents: AnalyticsEvent[] = v1.analyticsEvents.map((raw) => ({
    ...(raw as unknown as Omit<AnalyticsEvent, 'value' | 'campaignId' | 'productId' | 'companyId' | 'contactId'>),
    campaignId: toNullableId(raw.campaignId as string | null | undefined),
    productId: toNullableId(raw.productId as string | null | undefined),
    companyId: toNullableId(raw.companyId as string | null | undefined),
    contactId: toNullableId(raw.contactId as string | null | undefined),
    value: raw.value !== undefined && raw.value !== null ? wrapMoney(raw.value, DEFAULT_CURRENCY) : null,
  }));

  return {
    schemaVersion: SCHEMA_VERSION,
    workspaces,
    businessUnits,
    products,
    companies: v1.companies,
    contacts,
    productMatches,
    audiences: v1.audiences,
    trackingNumbers,
    campaigns,
    enrollments,
    workflowDefinitions,
    workflowVersions,
    executions,
    agents,
    agentRuns,
    conversations,
    calls,
    opportunities,
    tasks,
    approvals,
    activities,
    integrations: v1.integrations,
    analyticsEvents,
    settings: v1.settings,
  };
}
