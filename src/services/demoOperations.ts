import type {
  AgentRun,
  ApplicationMode,
  CallRecord,
  Company,
  ProductMatch,
  ReplyIntent,
  SalesEngineState,
  CampaignEnrollment,
} from '../domain/models';
import {
  attributeIncomingCall,
  calculateQualificationScore,
  checkDuplicateCompany,
  DEFAULT_WEIGHTS,
  determineQualificationStatus,
  getPrimaryCampaignDid,
  normalizeDomain,
  normalizePhone,
} from '../domain/logic';
import { DEFAULT_CURRENCY } from '../domain/money';

export class DemoOperationBlockedError extends Error {
  readonly operation: string;

  constructor(operation: string) {
    super(
      `Simulated operation "${operation}" is strictly blocked in production mode.`
    );
    this.name = 'DemoOperationBlockedError';
    this.operation = operation;
  }
}

/**
 * Hard guard ensuring simulated demo operations never execute in production mode.
 */
export function assertDemoMode(mode: ApplicationMode, operation: string): void {
  if (mode !== 'demo') {
    throw new DemoOperationBlockedError(operation);
  }
}

function demoUid(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export interface DiscoverySimulationResult {
  addedCount: number;
  newCompanies: Company[];
  newMatches: ProductMatch[];
  newEnrollments: CampaignEnrollment[];
  campaignName: string;
}

export function buildDiscoverySimulation(
  mode: ApplicationMode,
  state: SalesEngineState,
  campaignId: string
): DiscoverySimulationResult | null {
  assertDemoMode(mode, 'runDiscoverySimulation');

  const camp = state.campaigns.find((c) => c.id === campaignId);
  if (!camp) return null;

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

  const now = new Date().toISOString();
  const workingCompanies = [...state.companies];
  const newCompanies: Company[] = [];
  const newMatches: ProductMatch[] = [];
  const newEnrollments: CampaignEnrollment[] = [];

  for (const s of samples) {
    const dup = checkDuplicateCompany(workingCompanies, {
      website: s.website,
      phone: s.phone,
      email: s.email,
    });
    if (dup.isDuplicate) continue;

    const id = demoUid('comp');
    const company: Company = {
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
          id: demoUid('ev'),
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
    };
    workingCompanies.unshift(company);
    newCompanies.push(company);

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

    newMatches.push({
      id: demoUid('pm'),
      productId: camp.productId,
      targetType: 'company',
      companyId: id,
      contactId: null,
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

    newEnrollments.push({
      id: demoUid('enr'),
      campaignId: camp.id,
      targetType: 'company',
      companyId: id,
      contactId: null,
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
    addedCount: newCompanies.length,
    newCompanies,
    newMatches,
    newEnrollments,
    campaignName: camp.name,
  };
}

export function buildSimulatedIncomingCall(
  mode: ApplicationMode,
  state: SalesEngineState,
  opts?: {
    missed?: boolean;
    campaignId?: string;
    companyId?: string;
    contactId?: string;
    unknownCaller?: boolean;
  }
): {
  call: CallRecord;
  attr: ReturnType<typeof attributeIncomingCall>;
} {
  assertDemoMode(mode, 'simulateIncomingCall');

  const camp =
    (opts?.campaignId && state.campaigns.find((c) => c.id === opts.campaignId)) ||
    state.campaigns.find((c) => c.status === 'active') ||
    state.campaigns[0];

  const company = opts?.unknownCaller
    ? undefined
    : (opts?.companyId && state.companies.find((c) => c.id === opts.companyId)) ||
      state.companies.find((c) =>
        state.enrollments.some((e) => e.campaignId === camp?.id && e.companyId === c.id)
      ) ||
      state.companies[0];

  const contact = opts?.contactId
    ? state.contacts.find((ct) => ct.id === opts.contactId)
    : company
      ? state.contacts.find((ct) => ct.companyId === company.id)
      : undefined;

  const sourceNumber = opts?.unknownCaller
    ? '09128807766'
    : contact?.phone ?? company?.phone ?? '09121112233';
  const dialedDid = opts?.unknownCaller
    ? '021-88001000'
    : camp
      ? getPrimaryCampaignDid(state, camp.id)
      : '021-91094410';

  const attr = attributeIncomingCall(state, sourceNumber, dialedDid);
  const now = new Date().toISOString();

  const call: CallRecord = {
    id: demoUid('call'),
    providerCallId: `sim-call-${Date.now().toString(36)}`,
    providerEventId: `sim-evt-${Date.now().toString(36)}`,
    callDirection: 'inbound',
    sourceNumber,
    destinationNumber: dialedDid,
    dialedDid,
    trackingNumberId: attr.trackingNumber?.id ?? null,
    targetType: attr.targetType,
    companyId: attr.company?.id ?? null,
    contactId: attr.contact?.id ?? null,
    campaignId: attr.campaign?.id ?? null,
    productId: attr.campaign?.productId ?? null,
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
    ringStartedAt: now,
    answeredAt: null,
    endedAt: null,
    hangupCause: opts?.missed ? 'NO_ANSWER' : null,
  };

  return { call, attr };
}

export function buildSimulatedInboundReplyMessage(
  mode: ApplicationMode,
  channel: 'whatsapp' | 'telegram' | 'email' | 'sms',
  intent: ReplyIntent,
  text: string,
  now = new Date().toISOString()
) {
  assertDemoMode(mode, 'simulateInboundReply');

  return {
    id: demoUid('msg'),
    providerMessageId: `sim-msg-${Date.now().toString(36)}`,
    providerConversationId: null,
    idempotencyKey: `sim-idem-${Date.now().toString(36)}`,
    direction: 'inbound' as const,
    channel,
    text,
    sentAt: now,
    receivedAt: now,
    deliveryStatus: 'read' as const,
    errorCode: null,
    replyIntent: intent,
  };
}

export function buildSimulatedAgentRun(
  mode: ApplicationMode,
  state: SalesEngineState,
  agentId: string,
  now = new Date().toISOString()
): AgentRun | null {
  assertDemoMode(mode, 'triggerAgentDemoRun');

  const agent = state.agents.find((a) => a.id === agentId);
  if (!agent || !agent.enabled) return null;

  return {
    id: demoUid('run'),
    agentId,
    campaignId: state.campaigns[0]?.id ?? null,
    companyId: state.companies[0]?.id ?? null,
    contactId: null,
    taskTitle: `اجرای آزمایشی ${agent.roleTitle}`,
    inputsSummary: 'sample_context=active_campaign',
    outputSummary: 'خروجی ساختاریافته طبق JSON Schema تعریف‌شده تولید و اعتبارسنجی شد.',
    status: 'completed',
    durationMs: 900 + Math.floor(Math.random() * 1400),
    estimatedCost: { amount: 9500, currency: DEFAULT_CURRENCY },
    actionsTaken: ['اعتبارسنجی ورودی', 'بررسی مجوز ابزارها', 'ثبت خروجی'],
    createdAt: now,
  };
}
