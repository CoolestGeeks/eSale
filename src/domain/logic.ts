import type {
  CallRecord,
  Campaign,
  Company,
  Contact,
  JsonSchemaObject,
  Money,
  QualificationStatus,
  QualificationWeights,
  SalesEngineState,
  ScoreBreakdown,
  TrackingNumber,
  WorkflowConditionGroup,
  WorkflowDefinition,
  WorkflowEdgeModel,
  WorkflowNodeModel,
  WorkflowVersion,
} from './models';
import {
  DEFAULT_CURRENCY,
  divideMoney,
  sumMoneyByCurrency,
  type CurrencyTotalsSummary,
} from './money';
import { validateJsonSchemaObject, validateWorkflowConditionGroup } from './validation';
import { findInvalidVariables } from './variables';

/* -------------------------------------------------------------------------- */
/* Normalization & Deduplication                                               */
/* -------------------------------------------------------------------------- */

export function normalizeDomain(input: string): string {
  const cleaned = input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('?')[0];
  return cleaned;
}

export function normalizePhone(input: string): string {
  const digits = input.replace(/[^\d+]/g, '');
  if (digits.startsWith('+98')) return '0' + digits.slice(3);
  if (digits.startsWith('0098')) return '0' + digits.slice(4);
  if (digits.startsWith('98') && digits.length >= 11) return '0' + digits.slice(2);
  return digits.replace(/\D/g, '');
}

export function normalizeEmail(input: string): string {
  return input.trim().toLowerCase();
}

export interface DuplicateCheckResult {
  isDuplicate: boolean;
  matchedCompany: Company | null;
  matchedBy: ('domain' | 'phone' | 'email')[];
}

export function checkDuplicateCompany(
  companies: Company[],
  candidate: { domain?: string; website?: string; phone?: string; email?: string },
  ignoreId?: string
): DuplicateCheckResult {
  const candDomain = normalizeDomain(candidate.domain || candidate.website || '');
  const candPhone = normalizePhone(candidate.phone || '');
  const candEmail = normalizeEmail(candidate.email || '');

  for (const company of companies) {
    if (ignoreId && company.id === ignoreId) continue;
    const matchedBy: ('domain' | 'phone' | 'email')[] = [];
    const compDomain = normalizeDomain(company.domain || company.website);
    const compPhone = normalizePhone(company.phone);
    const compEmail = normalizeEmail(company.email);

    if (candDomain && compDomain && candDomain === compDomain) {
      matchedBy.push('domain');
    }
    if (candPhone && compPhone && candPhone.length >= 7 && candPhone === compPhone) {
      matchedBy.push('phone');
    }
    if (candEmail && compEmail && candEmail === compEmail) {
      matchedBy.push('email');
    }

    if (matchedBy.length > 0) {
      return { isDuplicate: true, matchedCompany: company, matchedBy };
    }
  }

  return { isDuplicate: false, matchedCompany: null, matchedBy: [] };
}

export interface DuplicateContactCheckResult {
  isDuplicate: boolean;
  matchedContact: Contact | null;
  matchedBy: ('phone' | 'email')[];
}

export function checkDuplicateContact(
  contacts: Contact[],
  candidate: { phone?: string; email?: string },
  ignoreId?: string
): DuplicateContactCheckResult {
  const candPhone = normalizePhone(candidate.phone || '');
  const candEmail = normalizeEmail(candidate.email || '');

  for (const contact of contacts) {
    if (ignoreId && contact.id === ignoreId) continue;
    const matchedBy: ('phone' | 'email')[] = [];
    const ctPhone = normalizePhone(contact.phone);
    const ctEmail = normalizeEmail(contact.email);

    if (candPhone && ctPhone && candPhone.length >= 7 && candPhone === ctPhone) {
      matchedBy.push('phone');
    }
    if (candEmail && ctEmail && candEmail === ctEmail) {
      matchedBy.push('email');
    }

    if (matchedBy.length > 0) {
      return { isDuplicate: true, matchedContact: contact, matchedBy };
    }
  }

  return { isDuplicate: false, matchedContact: null, matchedBy: [] };
}

/* -------------------------------------------------------------------------- */
/* Qualification Scoring                                                       */
/* -------------------------------------------------------------------------- */

export const DEFAULT_WEIGHTS: QualificationWeights = {
  industryFit: 20,
  productRelevance: 25,
  businessActivity: 15,
  buyingSignals: 20,
  contactQuality: 10,
  decisionMakerAvailability: 10,
};

export function calculateQualificationScore(
  breakdown: ScoreBreakdown,
  weights: QualificationWeights = DEFAULT_WEIGHTS
): number {
  const totalWeight =
    weights.industryFit +
    weights.productRelevance +
    weights.businessActivity +
    weights.buyingSignals +
    weights.contactQuality +
    weights.decisionMakerAvailability;

  if (totalWeight <= 0) return 0;

  const weighted =
    breakdown.industryFit * weights.industryFit +
    breakdown.productRelevance * weights.productRelevance +
    breakdown.businessActivity * weights.businessActivity +
    breakdown.buyingSignals * weights.buyingSignals +
    breakdown.contactQuality * weights.contactQuality +
    breakdown.decisionMakerAvailability * weights.decisionMakerAvailability;

  return Math.max(0, Math.min(100, Math.round(weighted / totalWeight)));
}

export function determineQualificationStatus(
  score: number,
  threshold = 70
): QualificationStatus {
  if (score >= threshold) return 'qualified';
  if (score >= threshold - 20) return 'review_required';
  return 'disqualified';
}

/* -------------------------------------------------------------------------- */
/* Tracking Number Helpers                                                     */
/* -------------------------------------------------------------------------- */

export function getCampaignTrackingNumbers(
  state: Pick<SalesEngineState, 'trackingNumbers'>,
  campaignId: string
): TrackingNumber[] {
  return state.trackingNumbers.filter((tn) => tn.campaignIds.includes(campaignId));
}

export function getPrimaryCampaignDid(
  state: Pick<SalesEngineState, 'trackingNumbers'>,
  campaignId: string
): string {
  const active = state.trackingNumbers.find(
    (tn) => tn.campaignIds.includes(campaignId) && tn.status === 'active'
  );
  const any = state.trackingNumbers.find((tn) => tn.campaignIds.includes(campaignId));
  return (active ?? any)?.number ?? '—';
}

/* -------------------------------------------------------------------------- */
/* KPI & Multi-Currency Revenue Calculations                                   */
/* -------------------------------------------------------------------------- */

export interface ComputedKPIs {
  activeProducts: number;
  activeCampaigns: number;
  totalProspects: number;
  qualifiedProspects: number;
  qualificationRate: number | null;
  totalInboundCalls: number;
  answeredCalls: number;
  missedCalls: number;
  qualifiedInboundCalls: number;
  unknownAttributionCalls: number;
  qualifiedCallRate: number | null;
  activeOpportunities: number;
  wonDeals: number;
  lostDeals: number;
  /** Single-currency total when all won deals share one currency; null if mixed. */
  campaignRevenue: Money | null;
  campaignRevenueByCurrency: CurrencyTotalsSummary;
  pipelineValue: Money | null;
  pipelineValueByCurrency: CurrencyTotalsSummary;
  totalCampaignCost: Money | null;
  totalCampaignCostByCurrency: CurrencyTotalsSummary;
  costPerQualifiedCall: Money | null;
  callToSaleConversion: number | null;
  pendingApprovals: number;
  openTasks: number;
}

export function safeRatioPercent(numerator: number, denominator: number): number | null {
  if (!denominator || denominator <= 0) return null;
  return (numerator / denominator) * 100;
}

export function safeDivide(numerator: number, denominator: number): number | null {
  if (!denominator || denominator <= 0) return null;
  return numerator / denominator;
}

export function isWithinDateRange(isoDate: string, days: number | 'all', referenceNow?: number): boolean {
  if (days === 'all') return true;
  const now = referenceNow ?? Date.now();
  const target = new Date(isoDate).getTime();
  if (Number.isNaN(target)) return true;
  const diffDays = (now - target) / (1000 * 60 * 60 * 24);
  return diffDays <= days;
}

export function getCampaignTotalCost(campaign: Campaign): CurrencyTotalsSummary {
  return sumMoneyByCurrency(
    [campaign.costs.discovery, campaign.costs.ai, campaign.costs.communication],
    DEFAULT_CURRENCY
  );
}

export function computeDashboardKPIs(
  state: SalesEngineState,
  filters?: {
    productId?: string;
    campaignId?: string;
    businessUnitId?: string;
    days?: number | 'all';
    now?: number;
  }
): ComputedKPIs {
  const days = filters?.days ?? 'all';
  const now = filters?.now ?? Date.now();
  const productId = filters?.productId || 'all';
  const campaignId = filters?.campaignId || 'all';
  const businessUnitId = filters?.businessUnitId || 'all';

  const campaigns = state.campaigns.filter(
    (c) =>
      (productId === 'all' || c.productId === productId) &&
      (campaignId === 'all' || c.id === campaignId) &&
      (businessUnitId === 'all' || c.businessUnitId === businessUnitId)
  );
  const campaignIds = new Set(campaigns.map((c) => c.id));

  const calls = state.calls.filter((call) => {
    const matchDate = isWithinDateRange(call.startedAt, days, now);
    const matchProduct = productId === 'all' || call.productId === productId;
    const matchCampaign = campaignId === 'all' || call.campaignId === campaignId;
    const matchBu =
      businessUnitId === 'all' ||
      (call.campaignId ? campaignIds.has(call.campaignId) : false);
    return matchDate && matchProduct && matchCampaign && matchBu;
  });

  const opportunities = state.opportunities.filter((opp) => {
    const matchDate = isWithinDateRange(opp.createdAt, days, now);
    const matchProduct = productId === 'all' || opp.productId === productId;
    const matchCampaign = campaignId === 'all' || opp.campaignId === campaignId;
    const matchBu =
      businessUnitId === 'all' ||
      (opp.campaignId ? campaignIds.has(opp.campaignId) : false);
    return matchDate && matchProduct && matchCampaign && matchBu;
  });

  const matches = state.productMatches.filter(
    (m) => productId === 'all' || m.productId === productId
  );

  const relevantEnrollments = state.enrollments.filter(
    (e) => campaignId === 'all' || e.campaignId === campaignId
  );
  const enrolledCompanyIds = new Set(
    relevantEnrollments.filter((e) => e.companyId !== null).map((e) => e.companyId as string)
  );
  const enrolledIndividualIds = new Set(
    relevantEnrollments
      .filter((e) => e.targetType === 'individual' && e.contactId !== null)
      .map((e) => e.contactId as string)
  );

  const relevantCompanies =
    campaignId === 'all'
      ? state.companies
      : state.companies.filter((c) => enrolledCompanyIds.has(c.id));

  const standaloneIndividuals = state.contacts.filter((ct) => ct.companyId === null);
  const relevantIndividuals =
    campaignId === 'all' && productId === 'all'
      ? standaloneIndividuals
      : standaloneIndividuals.filter((ct) => enrolledIndividualIds.has(ct.id));

  const qualifiedCompanyIds = new Set(
    matches
      .filter((m) => m.qualificationStatus === 'qualified' && m.targetType === 'company' && m.companyId)
      .map((m) => m.companyId as string)
  );
  const qualifiedIndividualIds = new Set(
    matches
      .filter((m) => m.qualificationStatus === 'qualified' && m.targetType === 'individual' && m.contactId)
      .map((m) => m.contactId as string)
  );

  const qualifiedProspects =
    relevantCompanies.filter((c) => qualifiedCompanyIds.has(c.id)).length +
    relevantIndividuals.filter((ct) => qualifiedIndividualIds.has(ct.id)).length;
  const totalProspects = relevantCompanies.length + relevantIndividuals.length;

  const totalInboundCalls = calls.length;
  const answeredCalls = calls.filter(
    (c) => c.status === 'answered' || c.status === 'ended'
  ).length;
  const missedCalls = calls.filter((c) => c.status === 'missed').length;
  const qualifiedInboundCalls = calls.filter((c) => c.isQualified).length;
  const unknownAttributionCalls = calls.filter(
    (c) => c.attributionStatus === 'unknown'
  ).length;

  const activeOpportunities = opportunities.filter(
    (o) => o.stage !== 'won' && o.stage !== 'lost'
  ).length;
  const wonOpps = opportunities.filter((o) => o.stage === 'won');
  const wonFromCalls = wonOpps.filter((o) => Boolean(o.sourceCallId)).length;
  const lostDeals = opportunities.filter((o) => o.stage === 'lost').length;

  const campaignRevenueByCurrency = sumMoneyByCurrency(
    wonOpps.map((o) => o.value),
    DEFAULT_CURRENCY
  );
  const pipelineValueByCurrency = sumMoneyByCurrency(
    opportunities.filter((o) => o.stage !== 'won' && o.stage !== 'lost').map((o) => o.value),
    DEFAULT_CURRENCY
  );

  const costItems: Money[] = [];
  for (const camp of campaigns) {
    if (!campaignIds.has(camp.id)) continue;
    costItems.push(camp.costs.discovery, camp.costs.ai, camp.costs.communication);
  }
  const totalCampaignCostByCurrency = sumMoneyByCurrency(costItems, DEFAULT_CURRENCY);

  return {
    activeProducts: state.products.filter(
      (p) => p.readiness === 'ready' && (businessUnitId === 'all' || p.businessUnitId === businessUnitId)
    ).length,
    activeCampaigns: campaigns.filter((c) => c.status === 'active').length,
    totalProspects,
    qualifiedProspects,
    qualificationRate: safeRatioPercent(qualifiedProspects, totalProspects),
    totalInboundCalls,
    answeredCalls,
    missedCalls,
    qualifiedInboundCalls,
    unknownAttributionCalls,
    qualifiedCallRate: safeRatioPercent(qualifiedInboundCalls, totalInboundCalls),
    activeOpportunities,
    wonDeals: wonOpps.length,
    lostDeals,
    campaignRevenue: campaignRevenueByCurrency.singleCurrencyTotal,
    campaignRevenueByCurrency,
    pipelineValue: pipelineValueByCurrency.singleCurrencyTotal,
    pipelineValueByCurrency,
    totalCampaignCost: totalCampaignCostByCurrency.singleCurrencyTotal,
    totalCampaignCostByCurrency,
    costPerQualifiedCall: divideMoney(
      totalCampaignCostByCurrency.singleCurrencyTotal,
      qualifiedInboundCalls
    ),
    callToSaleConversion: safeRatioPercent(wonFromCalls, qualifiedInboundCalls),
    pendingApprovals: state.approvals.filter((a) => a.status === 'pending').length,
    openTasks: state.tasks.filter((t) => t.status !== 'done').length,
  };
}

/* -------------------------------------------------------------------------- */
/* Call Attribution Logic (TrackingNumber-based, never guesses)                */
/* -------------------------------------------------------------------------- */

export interface CallAttributionResult {
  company: Company | null;
  contact: Contact | null;
  campaign: Campaign | null;
  trackingNumber: TrackingNumber | null;
  targetType: 'company' | 'individual' | null;
  attributionStatus: 'attributed' | 'unknown';
  attributionModel: CallRecord['attributionModel'];
}

export function attributeIncomingCall(
  state: Pick<
    SalesEngineState,
    'companies' | 'contacts' | 'campaigns' | 'enrollments' | 'trackingNumbers'
  >,
  callerNumber: string,
  dialedDid: string
): CallAttributionResult {
  const normCaller = normalizePhone(callerNumber);
  const normDid = normalizePhone(dialedDid);

  const contact =
    state.contacts.find((c) => normalizePhone(c.phone) === normCaller) ?? null;
  const company = contact
    ? contact.companyId
      ? state.companies.find((co) => co.id === contact.companyId) ?? null
      : null
    : state.companies.find((co) => normalizePhone(co.phone) === normCaller) ?? null;

  const targetType: 'company' | 'individual' | null = company
    ? 'company'
    : contact
      ? 'individual'
      : null;

  // Primary attribution: active TrackingNumber exact normalized DID match
  const matchedTracking =
    state.trackingNumbers.find(
      (tn) => normalizePhone(tn.normalizedNumber || tn.number) === normDid
    ) ?? null;

  if (matchedTracking && matchedTracking.campaignIds.length > 0) {
    // Only attribute deterministically if there is a clear primary campaign or single match.
    // For shared tracking numbers, pick the first active linked campaign.
    const linkedCampaigns = matchedTracking.campaignIds
      .map((id) => state.campaigns.find((c) => c.id === id))
      .filter((c): c is Campaign => Boolean(c));

    const resolvedCampaign =
      linkedCampaigns.length === 1
        ? linkedCampaigns[0]
        : linkedCampaigns.find((c) => c.status === 'active') ?? linkedCampaigns[0] ?? null;

    if (resolvedCampaign) {
      return {
        company,
        contact,
        campaign: resolvedCampaign,
        trackingNumber: matchedTracking,
        targetType,
        attributionStatus: 'attributed',
        attributionModel: 'call_number',
      };
    }
  }

  // Never guess campaign if DID is unrecognized or unlinked.
  return {
    company,
    contact,
    campaign: null,
    trackingNumber: matchedTracking,
    targetType,
    attributionStatus: 'unknown',
    attributionModel: 'unknown',
  };
}

/* -------------------------------------------------------------------------- */
/* Workflow Versioning (Immutable Published Versions)                          */
/* -------------------------------------------------------------------------- */

export function getWorkflowVersionForEditing(
  definition: WorkflowDefinition,
  versions: WorkflowVersion[]
): WorkflowVersion | null {
  if (definition.draftVersionId) {
    const draft = versions.find((v) => v.id === definition.draftVersionId);
    if (draft) return draft;
  }
  if (definition.publishedVersionId) {
    return versions.find((v) => v.id === definition.publishedVersionId) ?? null;
  }
  const forDef = versions
    .filter((v) => v.workflowId === definition.id)
    .sort((a, b) => b.versionNumber - a.versionNumber);
  return forDef[0] ?? null;
}

export function getWorkflowVersionHistory(
  versions: WorkflowVersion[],
  workflowId: string
): WorkflowVersion[] {
  return versions
    .filter((v) => v.workflowId === workflowId)
    .sort((a, b) => b.versionNumber - a.versionNumber);
}

/**
 * Saves changes exclusively to a draft WorkflowVersion.
 * NEVER overwrites or mutates a published or archived version.
 */
export function saveWorkflowDraft(
  definitions: WorkflowDefinition[],
  versions: WorkflowVersion[],
  workflowId: string,
  nodes: WorkflowNodeModel[],
  edges: WorkflowEdgeModel[],
  options?: { changeSummary?: string; now?: string; newVersionId?: string }
): {
  definitions: WorkflowDefinition[];
  versions: WorkflowVersion[];
  savedVersion: WorkflowVersion;
} {
  const def = definitions.find((d) => d.id === workflowId);
  if (!def) {
    throw new Error(`WorkflowDefinition not found: "${workflowId}"`);
  }
  const now = options?.now ?? new Date().toISOString();
  const clonedNodes = structuredClone(nodes);
  const clonedEdges = structuredClone(edges);

  const existingDraft = def.draftVersionId
    ? versions.find((v) => v.id === def.draftVersionId && v.status === 'draft')
    : undefined;

  if (existingDraft) {
    const updatedDraft: WorkflowVersion = {
      ...existingDraft,
      nodes: clonedNodes,
      edges: clonedEdges,
      changeSummary: options?.changeSummary ?? existingDraft.changeSummary,
    };
    return {
      definitions: definitions.map((d) => (d.id === workflowId ? { ...d, updatedAt: now } : d)),
      versions: versions.map((v) => (v.id === existingDraft.id ? updatedDraft : v)),
      savedVersion: updatedDraft,
    };
  }

  const maxVersionNumber = versions
    .filter((v) => v.workflowId === workflowId)
    .reduce((max, v) => Math.max(max, v.versionNumber), 0);

  const newDraft: WorkflowVersion = {
    id: options?.newVersionId ?? `wfv-${workflowId}-v${maxVersionNumber + 1}-${Date.now().toString(36)}`,
    workflowId,
    versionNumber: maxVersionNumber + 1,
    nodes: clonedNodes,
    edges: clonedEdges,
    status: 'draft',
    createdAt: now,
    publishedAt: null,
    changeSummary: options?.changeSummary ?? `پیش‌نویس نسخه ${maxVersionNumber + 1}`,
  };

  return {
    definitions: definitions.map((d) =>
      d.id === workflowId ? { ...d, draftVersionId: newDraft.id, updatedAt: now } : d
    ),
    versions: [newDraft, ...versions],
    savedVersion: newDraft,
  };
}

/**
 * Publishes a draft version as an immutable published WorkflowVersion.
 * Existing published versions are never mutated (marked archived only if superseded,
 * or preserved with their original nodes/edges/publishedAt untouched).
 */
export function publishWorkflowVersion(
  definitions: WorkflowDefinition[],
  versions: WorkflowVersion[],
  workflowId: string,
  versionId?: string,
  options?: { changeSummary?: string; now?: string }
): {
  definitions: WorkflowDefinition[];
  versions: WorkflowVersion[];
  publishedVersion: WorkflowVersion;
} {
  const def = definitions.find((d) => d.id === workflowId);
  if (!def) {
    throw new Error(`WorkflowDefinition not found: "${workflowId}"`);
  }
  const targetId = versionId ?? def.draftVersionId;
  if (!targetId) {
    throw new Error(`No draft version available to publish for workflow "${workflowId}".`);
  }
  const target = versions.find((v) => v.id === targetId && v.workflowId === workflowId);
  if (!target) {
    throw new Error(`WorkflowVersion not found: "${targetId}".`);
  }
  if (target.status === 'published') {
    throw new Error(`WorkflowVersion "${targetId}" is already published and immutable.`);
  }
  if (target.status === 'archived') {
    throw new Error(`WorkflowVersion "${targetId}" is archived and cannot be re-published.`);
  }

  const now = options?.now ?? new Date().toISOString();
  const publishedVersion: WorkflowVersion = {
    ...target,
    status: 'published',
    publishedAt: now,
    changeSummary: options?.changeSummary ?? target.changeSummary ?? `انتشار نسخه ${target.versionNumber}`,
  };

  const nextVersions = versions.map((v) => {
    if (v.id === publishedVersion.id) return publishedVersion;
    if (v.id === def.publishedVersionId && v.status === 'published') {
      return { ...v, status: 'archived' as const };
    }
    return v;
  });

  const nextDefinitions = definitions.map((d) =>
    d.id === workflowId
      ? {
          ...d,
          status: 'active' as const,
          publishedVersionId: publishedVersion.id,
          draftVersionId: d.draftVersionId === publishedVersion.id ? null : d.draftVersionId,
          updatedAt: now,
        }
      : d
  );

  return {
    definitions: nextDefinitions,
    versions: nextVersions,
    publishedVersion,
  };
}

/* -------------------------------------------------------------------------- */
/* Safe Structured Condition Evaluation (NO eval / NO Function)                */
/* -------------------------------------------------------------------------- */

function getNestedValue(context: Record<string, unknown>, path: string): unknown {
  const parts = path.split('.');
  let current: unknown = context;
  for (const part of parts) {
    if (current === null || current === undefined || typeof current !== 'object') {
      return undefined;
    }
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function evaluateWorkflowCondition(
  logic: WorkflowConditionGroup,
  context: Record<string, unknown>
): boolean {
  const validation = validateWorkflowConditionGroup(logic);
  if (!validation.valid || logic.rules.length === 0) {
    return false;
  }

  const evalRule = (rule: WorkflowConditionGroup['rules'][number]): boolean => {
    const actual = getNestedValue(context, rule.field);
    switch (rule.operator) {
      case 'exists':
        return actual !== undefined && actual !== null && actual !== '';
      case 'eq':
        return actual === rule.value;
      case 'neq':
        return actual !== rule.value;
      case 'gt':
        return typeof actual === 'number' && typeof rule.value === 'number' && actual > rule.value;
      case 'gte':
        return typeof actual === 'number' && typeof rule.value === 'number' && actual >= rule.value;
      case 'lt':
        return typeof actual === 'number' && typeof rule.value === 'number' && actual < rule.value;
      case 'lte':
        return typeof actual === 'number' && typeof rule.value === 'number' && actual <= rule.value;
      case 'contains':
        if (typeof actual === 'string' && typeof rule.value === 'string') {
          return actual.toLowerCase().includes(rule.value.toLowerCase());
        }
        if (Array.isArray(actual)) {
          return actual.includes(rule.value);
        }
        return false;
      case 'in':
        return Array.isArray(rule.value) && rule.value.includes(actual as string | number);
      default:
        return false;
    }
  };

  return logic.combinator === 'any'
    ? logic.rules.some(evalRule)
    : logic.rules.every(evalRule);
}

/* -------------------------------------------------------------------------- */
/* Workflow Validation                                                         */
/* -------------------------------------------------------------------------- */

export interface WorkflowValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  nodeId?: string;
  message: string;
}

export function validateWorkflow(workflow: {
  nodes: WorkflowNodeModel[];
  edges: WorkflowEdgeModel[];
}): WorkflowValidationIssue[] {
  const issues: WorkflowValidationIssue[] = [];
  const { nodes, edges } = workflow;

  const startNodes = nodes.filter((n) => n.type === 'start');
  const endNodes = nodes.filter((n) => n.type === 'end' || n.type === 'sales_handoff');

  if (startNodes.length === 0) {
    issues.push({
      id: 'missing-start',
      severity: 'error',
      message: 'Workflow فاقد گره شروع (Start) است.',
    });
  } else if (startNodes.length > 1) {
    issues.push({
      id: 'multiple-starts',
      severity: 'warning',
      nodeId: startNodes[1].id,
      message: 'بیش از یک گره شروع وجود دارد؛ بهتر است یک نقطه ورود واحد تعریف شود.',
    });
  }

  if (endNodes.length === 0) {
    issues.push({
      id: 'missing-end',
      severity: 'error',
      message: 'هیچ مسیر پایانی (End یا انتقال به فروش) در Workflow تعریف نشده است.',
    });
  }

  const outgoingCount = new Map<string, number>();
  const incomingCount = new Map<string, number>();
  for (const edge of edges) {
    outgoingCount.set(edge.source, (outgoingCount.get(edge.source) ?? 0) + 1);
    incomingCount.set(edge.target, (incomingCount.get(edge.target) ?? 0) + 1);
  }

  for (const node of nodes) {
    if (node.type !== 'start' && (incomingCount.get(node.id) ?? 0) === 0) {
      issues.push({
        id: `orphan-in-${node.id}`,
        severity: 'error',
        nodeId: node.id,
        message: `گره «${node.label}» هیچ ورودی متصلی ندارد.`,
      });
    }

    if (
      node.type !== 'end' &&
      node.type !== 'sales_handoff' &&
      (outgoingCount.get(node.id) ?? 0) === 0
    ) {
      issues.push({
        id: `dead-end-${node.id}`,
        severity: 'error',
        nodeId: node.id,
        message: `گره «${node.label}» به مرحله بعدی متصل نشده است.`,
      });
    }

    // Condition branch + structured condition validation
    if (node.type === 'condition') {
      if ((outgoingCount.get(node.id) ?? 0) < 2) {
        issues.push({
          id: `cond-branch-${node.id}`,
          severity: 'warning',
          nodeId: node.id,
          message: `گره شرطی «${node.label}» باید حداقل دو شاخه خروجی داشته باشد.`,
        });
      }
      const condCheck = validateWorkflowConditionGroup(node.config.conditions.logic);
      if (!condCheck.valid) {
        issues.push({
          id: `cond-invalid-${node.id}`,
          severity: 'error',
          nodeId: node.id,
          message: `ساختار شرط در گره «${node.label}» نامعتبر است: ${condCheck.errors.join(' ')}`,
        });
      } else if (node.config.conditions.logic.rules.length === 0) {
        issues.push({
          id: `cond-empty-${node.id}`,
          severity: 'warning',
          nodeId: node.id,
          message: `گره شرطی «${node.label}» هنوز قاعده شرطی ساختاریافته‌ای ندارد.`,
        });
      }
    }

    // AI Agent expected output JSON Schema check
    if (node.type === 'ai_agent') {
      const schemaCheck = validateJsonSchemaObject(node.config.outputs.expectedSchema);
      if (!schemaCheck.valid || Object.keys(node.config.outputs.expectedSchema.properties).length === 0) {
        issues.push({
          id: `agent-output-${node.id}`,
          severity: 'error',
          nodeId: node.id,
          message: `گره AI Agent «${node.label}» دارای JSON Schema معتبر برای خروجی نیست.`,
        });
      }
    }

    // Communication channel check
    if (node.type === 'communication' && !node.config.tools.channel) {
      issues.push({
        id: `comm-channel-${node.id}`,
        severity: 'error',
        nodeId: node.id,
        message: `گره ارتباطی «${node.label}» کانال ارسال مشخصی ندارد.`,
      });
    }

    // Variable validation
    const invalidVars = findInvalidVariables(node.config.instructions.prompt || '');
    if (invalidVars.length > 0) {
      issues.push({
        id: `invalid-vars-${node.id}`,
        severity: 'error',
        nodeId: node.id,
        message: `متغیر تعریف‌نشده در «${node.label}»: ${invalidVars.map((v) => `{{${v}}}`).join('، ')}`,
      });
    }

    // Error handling check
    if (!node.config.errorHandling.fallbackNotes.trim() && node.type !== 'start' && node.type !== 'end') {
      issues.push({
        id: `err-path-${node.id}`,
        severity: 'warning',
        nodeId: node.id,
        message: `راهکار مدیریت خطا برای گره «${node.label}» توضیح داده نشده است.`,
      });
    }
  }

  return issues;
}

export function createDefaultOutputSchema(type: WorkflowNodeModel['type']): JsonSchemaObject {
  if (type === 'ai_agent') {
    return {
      type: 'object',
      title: 'AgentNodeOutput',
      properties: {
        offer_angle: { type: 'string', description: 'زاویه پیشنهادی پیام فروش' },
        reasoning: { type: 'string', description: 'استدلال و ارجاع به شواهد' },
        confidence: { type: 'number', description: 'درجه اطمینان بین ۰ تا ۱۰۰' },
      },
      required: ['offer_angle', 'reasoning', 'confidence'],
      additionalProperties: false,
    };
  }
  if (type === 'qualification') {
    return {
      type: 'object',
      title: 'QualificationOutput',
      properties: {
        fit_score: { type: 'number', description: 'امتیاز تناسب بین ۰ تا ۱۰۰' },
        status: {
          type: 'string',
          enum: ['qualified', 'review_required', 'disqualified'],
          description: 'وضعیت صلاحیت',
        },
      },
      required: ['fit_score', 'status'],
      additionalProperties: false,
    };
  }
  return {
    type: 'object',
    title: 'NodeResult',
    properties: {
      status: { type: 'string', enum: ['ok', 'skipped', 'needs_approval'] },
    },
    required: ['status'],
    additionalProperties: true,
  };
}

export function createDefaultNodeConfig(type: WorkflowNodeModel['type']): WorkflowNodeModel['config'] {
  return {
    general: {
      description: 'پیکربندی اولیه این مرحله در قیف بازاریابی',
      enabled: true,
    },
    instructions: {
      prompt:
        type === 'communication'
          ? 'با توجه به {{prospect.research_summary}} یک پیشنهاد برای {{company.name}} پیرامون {{product.name}} تنظیم کن. CTA: {{campaign.cta}}'
          : type === 'ai_agent'
            ? 'تحلیل تناسب {{company.name}} با {{product.name}} بر اساس امتیاز {{prospect.fit_score}}.'
            : '',
      variables:
        type === 'communication'
          ? ['company.name', 'product.name', 'prospect.research_summary', 'campaign.cta']
          : type === 'ai_agent'
            ? ['company.name', 'product.name', 'prospect.fit_score']
            : [],
    },
    inputs: {
      requiredVariables: type === 'start' ? [] : ['company.name'],
    },
    tools: {
      allowedTools:
        type === 'research'
          ? ['website_analyzer', 'public_profile_reader']
          : type === 'discovery'
            ? ['search_engines', 'maps_places']
            : [],
      channel: type === 'communication' ? 'whatsapp' : undefined,
      waitDuration: type === 'wait' ? '48 ساعت' : undefined,
      sources: type === 'discovery' ? ['موتورهای جستجو', 'دایرکتوری‌های تجاری'] : undefined,
    },
    conditions: {
      logic: {
        combinator: 'all',
        rules:
          type === 'condition'
            ? [{ id: 'rule-default', field: 'prospect.reply_received', operator: 'eq', value: true }]
            : type === 'qualification'
              ? [{ id: 'rule-score', field: 'prospect.fit_score', operator: 'gte', value: 75 }]
              : [],
      },
      trueLabel: type === 'condition' ? 'بله / علاقه‌مند' : undefined,
      falseLabel: type === 'condition' ? 'خیر / بدون پاسخ' : undefined,
      threshold: type === 'qualification' ? 75 : undefined,
    },
    outputs: {
      expectedSchema: createDefaultOutputSchema(type),
    },
    scheduling: {
      windowStart: '09:00',
      windowEnd: '18:00',
      maxPerDay: 40,
      requireApproval: type === 'communication' || type === 'human_review',
    },
    errorHandling: {
      onFailure: 'pause_for_review',
      maxRetries: 2,
      fallbackNotes: 'در صورت خطا یا پاسخ نامشخص، مخاطب به صف بررسی انسانی ارجاع داده می‌شود.',
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Multi-Currency Breakdown Helpers                                            */
/* -------------------------------------------------------------------------- */

export function revenueByProduct(state: SalesEngineState): {
  productId: string;
  name: string;
  currency: string;
  revenue: number;
  pipeline: number;
  revenueByCurrency: CurrencyTotalsSummary;
  pipelineByCurrency: CurrencyTotalsSummary;
  wonCount: number;
}[] {
  return state.products.map((product) => {
    const opps = state.opportunities.filter((o) => o.productId === product.id);
    const won = opps.filter((o) => o.stage === 'won');
    const active = opps.filter((o) => o.stage !== 'won' && o.stage !== 'lost');
    const revenueByCurrency = sumMoneyByCurrency(won.map((o) => o.value), product.unitPrice.currency);
    const pipelineByCurrency = sumMoneyByCurrency(
      active.map((o) => o.value),
      product.unitPrice.currency
    );
    return {
      productId: product.id,
      name: product.name,
      currency: product.unitPrice.currency,
      revenue: revenueByCurrency.singleCurrencyTotal?.amount ?? 0,
      pipeline: pipelineByCurrency.singleCurrencyTotal?.amount ?? 0,
      revenueByCurrency,
      pipelineByCurrency,
      wonCount: won.length,
    };
  });
}

export function revenueByCampaign(state: SalesEngineState): {
  id: string;
  name: string;
  revenue: number;
  revenueByCurrency: CurrencyTotalsSummary;
  calls: number;
  qualifiedCalls: number;
  cost: number;
  costByCurrency: CurrencyTotalsSummary;
  costPerQualifiedCall: Money | null;
}[] {
  return state.campaigns.map((camp) => {
    const opps = state.opportunities.filter((o) => o.campaignId === camp.id && o.stage === 'won');
    const calls = state.calls.filter((c) => c.campaignId === camp.id);
    const qualifiedCalls = calls.filter((c) => c.isQualified).length;
    const costByCurrency = getCampaignTotalCost(camp);
    const revenueByCurrency = sumMoneyByCurrency(opps.map((o) => o.value), DEFAULT_CURRENCY);
    return {
      id: camp.id,
      name: camp.name,
      revenue: revenueByCurrency.singleCurrencyTotal?.amount ?? 0,
      revenueByCurrency,
      calls: calls.length,
      qualifiedCalls,
      cost: costByCurrency.singleCurrencyTotal?.amount ?? 0,
      costByCurrency,
      costPerQualifiedCall: divideMoney(costByCurrency.singleCurrencyTotal, qualifiedCalls),
    };
  });
}

export function computeFunnelCounts(
  state: SalesEngineState,
  campaignId = 'all'
): { stage: string; label: string; count: number }[] {
  const enrollments = state.enrollments.filter((e) => campaignId === 'all' || e.campaignId === campaignId);
  const stages: { stage: string; label: string; order: number }[] = [
    { stage: 'discovered', label: 'شناسایی‌شده', order: 1 },
    { stage: 'researched', label: 'تحقیق‌شده', order: 2 },
    { stage: 'qualified', label: 'واجد شرایط', order: 3 },
    { stage: 'approved', label: 'تأییدشده', order: 4 },
    { stage: 'initial_outreach', label: 'ارتباط اولیه', order: 5 },
    { stage: 'responded', label: 'پاسخ داده', order: 6 },
    { stage: 'sales_handoff', label: 'انتقال به فروش', order: 7 },
  ];

  const orderMap: Record<string, number> = {
    discovered: 1,
    researched: 2,
    qualified: 3,
    approved: 4,
    entered_campaign: 4,
    initial_outreach: 5,
    follow_up: 5,
    responded: 6,
    interested: 6,
    sales_handoff: 7,
    disqualified: 0,
    opted_out: 0,
  };

  return stages.map((st) => ({
    stage: st.stage,
    label: st.label,
    count: enrollments.filter((e) => (orderMap[e.funnelStage] ?? 0) >= st.order).length,
  }));
}
