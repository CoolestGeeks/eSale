import type {
  CallRecord,
  Campaign,
  Company,
  Contact,
  QualificationStatus,
  QualificationWeights,
  SalesEngineState,
  ScoreBreakdown,
  Workflow,
  WorkflowNodeModel,
} from './models';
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
/* KPI & Revenue Calculations (Strict Zero-Denominator -> null / N/A)          */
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
  campaignRevenue: number;
  pipelineValue: number;
  totalCampaignCost: number;
  costPerQualifiedCall: number | null;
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

export function computeDashboardKPIs(
  state: SalesEngineState,
  filters?: { productId?: string; campaignId?: string; days?: number | 'all'; now?: number }
): ComputedKPIs {
  const days = filters?.days ?? 'all';
  const now = filters?.now ?? Date.now();
  const productId = filters?.productId || 'all';
  const campaignId = filters?.campaignId || 'all';

  const campaigns = state.campaigns.filter(
    (c) =>
      (productId === 'all' || c.productId === productId) &&
      (campaignId === 'all' || c.id === campaignId)
  );
  const campaignIds = new Set(campaigns.map((c) => c.id));

  const calls = state.calls.filter((call) => {
    const matchDate = isWithinDateRange(call.startedAt, days, now);
    const matchProduct = productId === 'all' || call.productId === productId;
    const matchCampaign =
      campaignId === 'all' || call.campaignId === campaignId;
    return matchDate && matchProduct && matchCampaign;
  });

  const opportunities = state.opportunities.filter((opp) => {
    const matchDate = isWithinDateRange(opp.createdAt, days, now);
    const matchProduct = productId === 'all' || opp.productId === productId;
    const matchCampaign = campaignId === 'all' || opp.campaignId === campaignId;
    return matchDate && matchProduct && matchCampaign;
  });

  const matches = state.productMatches.filter(
    (m) => productId === 'all' || m.productId === productId
  );
  const enrolledCompanyIds = new Set(
    state.enrollments
      .filter((e) => campaignId === 'all' || e.campaignId === campaignId)
      .map((e) => e.companyId)
  );
  const relevantCompanies =
    campaignId === 'all'
      ? state.companies
      : state.companies.filter((c) => enrolledCompanyIds.has(c.id));

  const qualifiedCompanyIds = new Set(
    matches
      .filter((m) => m.qualificationStatus === 'qualified' && m.companyId)
      .map((m) => m.companyId as string)
  );
  const qualifiedProspects = relevantCompanies.filter((c) =>
    qualifiedCompanyIds.has(c.id)
  ).length;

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
  const campaignRevenue = wonOpps.reduce((sum, o) => sum + o.value, 0);
  const pipelineValue = opportunities
    .filter((o) => o.stage !== 'won' && o.stage !== 'lost')
    .reduce((sum, o) => sum + o.value, 0);

  const totalCampaignCost = campaigns
    .filter((c) => campaignIds.has(c.id))
    .reduce((sum, c) => sum + c.costs.discovery + c.costs.ai + c.costs.communication, 0);

  return {
    activeProducts: state.products.filter((p) => p.readiness === 'ready').length,
    activeCampaigns: campaigns.filter((c) => c.status === 'active').length,
    totalProspects: relevantCompanies.length + (campaignId === 'all' && productId === 'all' ? state.individuals.length : 0),
    qualifiedProspects,
    qualificationRate: safeRatioPercent(qualifiedProspects, relevantCompanies.length),
    totalInboundCalls,
    answeredCalls,
    missedCalls,
    qualifiedInboundCalls,
    unknownAttributionCalls,
    qualifiedCallRate: safeRatioPercent(qualifiedInboundCalls, totalInboundCalls),
    activeOpportunities,
    wonDeals: wonOpps.length,
    lostDeals,
    campaignRevenue,
    pipelineValue,
    totalCampaignCost,
    costPerQualifiedCall: safeDivide(totalCampaignCost, qualifiedInboundCalls),
    callToSaleConversion: safeRatioPercent(wonFromCalls, qualifiedInboundCalls),
    pendingApprovals: state.approvals.filter((a) => a.status === 'pending').length,
    openTasks: state.tasks.filter((t) => t.status !== 'done').length,
  };
}

/* -------------------------------------------------------------------------- */
/* Call Attribution Logic                                                      */
/* -------------------------------------------------------------------------- */

export interface CallAttributionResult {
  company: Company | null;
  contact: Contact | null;
  campaign: Campaign | null;
  attributionStatus: 'attributed' | 'unknown';
  attributionModel: CallRecord['attributionModel'];
}

export function attributeIncomingCall(
  state: Pick<SalesEngineState, 'companies' | 'contacts' | 'campaigns' | 'enrollments'>,
  callerNumber: string,
  dialedDid: string
): CallAttributionResult {
  const normCaller = normalizePhone(callerNumber);
  const normDid = normalizePhone(dialedDid);

  const contact =
    state.contacts.find((c) => normalizePhone(c.phone) === normCaller) ?? null;
  const company = contact
    ? state.companies.find((co) => co.id === contact.companyId) ?? null
    : state.companies.find((co) => normalizePhone(co.phone) === normCaller) ?? null;

  // 1. Primary: dedicated campaign DID match
  const didCampaign =
    state.campaigns.find((c) => normalizePhone(c.dedicatedDid) === normDid) ?? null;

  if (didCampaign) {
    return {
      company,
      contact,
      campaign: didCampaign,
      attributionStatus: 'attributed',
      attributionModel: 'call_number',
    };
  }

  // 2. Do NOT guess campaign if DID doesn't match
  return {
    company,
    contact,
    campaign: null,
    attributionStatus: 'unknown',
    attributionModel: 'unknown',
  };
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

export function validateWorkflow(workflow: Workflow): WorkflowValidationIssue[] {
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

    // Condition branch warning
    if (node.type === 'condition' && (outgoingCount.get(node.id) ?? 0) < 2) {
      issues.push({
        id: `cond-branch-${node.id}`,
        severity: 'warning',
        nodeId: node.id,
        message: `گره شرطی «${node.label}» باید حداقل دو شاخه خروجی داشته باشد.`,
      });
    }

    // AI Agent expected output check
    if (node.type === 'ai_agent' && !node.config.outputs.expectedSchema.trim()) {
      issues.push({
        id: `agent-output-${node.id}`,
        severity: 'error',
        nodeId: node.id,
        message: `گره AI Agent «${node.label}» خروجی ساختاریافته (Expected Output) ندارد.`,
      });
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
      expression: type === 'condition' ? 'prospect.reply_received == true' : '',
      trueLabel: type === 'condition' ? 'بله / علاقه‌مند' : undefined,
      falseLabel: type === 'condition' ? 'خیر / بدون پاسخ' : undefined,
      threshold: type === 'qualification' ? 75 : undefined,
    },
    outputs: {
      expectedSchema:
        type === 'ai_agent'
          ? '{ "offer_angle": "string", "reasoning": "string", "confidence": "number" }'
          : type === 'qualification'
            ? '{ "fit_score": "number", "status": "qualified|review_required|disqualified" }'
            : '{ "status": "ok" }',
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

export function revenueByProduct(state: SalesEngineState): { name: string; revenue: number; pipeline: number; wonCount: number }[] {
  return state.products.map((product) => {
    const opps = state.opportunities.filter((o) => o.productId === product.id);
    const won = opps.filter((o) => o.stage === 'won');
    const active = opps.filter((o) => o.stage !== 'won' && o.stage !== 'lost');
    return {
      name: product.name,
      revenue: won.reduce((s, o) => s + o.value, 0),
      pipeline: active.reduce((s, o) => s + o.value, 0),
      wonCount: won.length,
    };
  });
}

export function revenueByCampaign(state: SalesEngineState): {
  id: string;
  name: string;
  revenue: number;
  calls: number;
  qualifiedCalls: number;
  cost: number;
  costPerQualifiedCall: number | null;
}[] {
  return state.campaigns.map((camp) => {
    const opps = state.opportunities.filter((o) => o.campaignId === camp.id && o.stage === 'won');
    const calls = state.calls.filter((c) => c.campaignId === camp.id);
    const qualifiedCalls = calls.filter((c) => c.isQualified).length;
    const cost = camp.costs.discovery + camp.costs.ai + camp.costs.communication;
    return {
      id: camp.id,
      name: camp.name,
      revenue: opps.reduce((s, o) => s + o.value, 0),
      calls: calls.length,
      qualifiedCalls,
      cost,
      costPerQualifiedCall: safeDivide(cost, qualifiedCalls),
    };
  });
}

export function computeFunnelCounts(state: SalesEngineState, campaignId = 'all'): { stage: string; label: string; count: number }[] {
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
