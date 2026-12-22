import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attributeIncomingCall,
  checkDuplicateCompany,
  checkDuplicateContact,
  computeDashboardKPIs,
  evaluateWorkflowCondition,
  getCampaignTrackingNumbers,
  getWorkflowVersionForEditing,
  publishWorkflowVersion,
  saveWorkflowDraft,
} from './logic';
import {
  addMoneySameCurrency,
  createMoney,
  divideMoney,
  isValidCurrencyCode,
  sumMoneyByCurrency,
} from './money';
import {
  validateCampaignEnrollment,
  validateContact,
  validateConversation,
  validateJsonSchemaObject,
  validateOpportunity,
  validateProductMatch,
  validateWorkflowConditionGroup,
  validateWorkflowExecution,
} from './validation';
import {
  BU_GOLD_ID,
  BU_JEYHANI_ART_ID,
  BU_SOFTWARE_ID,
  LEGACY_STORAGE_KEY_V1,
  migrateV1ToV2,
  SCHEMA_VERSION,
  STORAGE_KEY_V2,
  type V1LikeState,
} from './migration';
import { loadOrMigrateState, type StorageLike } from '../repositories/mockRepository';
import { ApiNotImplementedError, ApiRepository } from '../repositories/apiRepository';
import {
  buildDiscoverySimulation,
  buildSimulatedAgentRun,
  buildSimulatedInboundReplyMessage,
  buildSimulatedIncomingCall,
  DemoOperationBlockedError,
} from '../services/demoOperations';
import { createSeedState } from '../mock/seedData';
import type { Contact, WorkflowConditionGroup } from './models';

function createMemoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => (Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null),
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

/* 1. B2B Target Validation */
test('B2B target validation accepts company + optional contact and rejects empty-string sentinel IDs', () => {
  const validMatch = validateProductMatch({
    id: 'pm-1',
    productId: 'prod-1',
    targetType: 'company',
    companyId: 'comp-1',
    contactId: null,
    fitScore: 80,
    breakdown: {
      industryFit: 80,
      productRelevance: 80,
      businessActivity: 80,
      buyingSignals: 80,
      contactQuality: 80,
      decisionMakerAvailability: 80,
    },
    qualificationStatus: 'qualified',
    reasons: [],
    positiveEvidence: [],
    missingEvidence: [],
    recommendedOffer: '',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(validMatch.valid, true);

  const emptySentinel = validateCampaignEnrollment({
    id: 'enr-1',
    campaignId: 'camp-1',
    targetType: 'company',
    companyId: 'comp-1',
    contactId: '',
    funnelStage: 'discovered',
    currentNodeId: 'n-start',
    status: 'active',
    fitScore: 75,
    lastTouchAt: '2026-01-01T00:00:00.000Z',
    attempts: 0,
    enrolledAt: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(emptySentinel.valid, false);
  assert.ok(emptySentinel.errors.some((e) => e.includes('empty string')));

  const convMissingContact = validateConversation({
    id: 'cv-1',
    targetType: 'company',
    companyId: 'comp-1',
    contactId: '',
    campaignId: 'camp-1',
    channel: 'whatsapp',
    status: 'open',
    unreadCount: 0,
    messages: [],
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(convMissingContact.valid, false);
});

/* 2. B2C Target Validation */
test('B2C target validation requires companyId=null and non-empty contactId', () => {
  const validIndividualContact: Contact = {
    id: 'ct-ind-1',
    companyId: null,
    name: 'سارا محمدی',
    role: 'خریدار فردی',
    phone: '09120001234',
    email: 'sara@example.com',
    isDecisionMaker: true,
    permissions: { sms: 'allowed', whatsapp: 'allowed', telegram: 'allowed', email: 'allowed', call: 'allowed' },
    doNotContact: false,
    preferredChannel: 'whatsapp',
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  assert.equal(validateContact(validIndividualContact).valid, true);

  const badContact = { ...validIndividualContact, companyId: '' };
  assert.equal(validateContact(badContact).valid, false);

  const validOpp = validateOpportunity({
    id: 'opp-ind-1',
    title: 'خرید تکی',
    targetType: 'individual',
    companyId: null,
    contactId: 'ct-ind-1',
    productId: 'prod-1',
    stage: 'new_opportunity',
    value: createMoney(25_000_000, 'IRR'),
    probability: 50,
    expectedCloseDate: '2026-02-01',
    assignedUser: 'owner',
    nextAction: 'تماس',
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(validOpp.valid, true);

  const invalidOpp = validateOpportunity({
    id: 'opp-ind-2',
    title: 'ناسازگار',
    targetType: 'individual',
    companyId: 'comp-1',
    contactId: 'ct-ind-1',
    productId: 'prod-1',
    stage: 'new_opportunity',
    value: createMoney(25_000_000, 'IRR'),
    probability: 50,
    expectedCloseDate: '2026-02-01',
    assignedUser: 'owner',
    nextAction: 'تماس',
    notes: '',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(invalidOpp.valid, false);

  const validExec = validateWorkflowExecution({
    id: 'exec-1',
    workflowDefinitionId: 'wf-1',
    workflowVersionId: 'wfv-1',
    campaignId: 'camp-1',
    targetType: 'individual',
    companyId: null,
    contactId: 'ct-ind-1',
    status: 'completed',
    currentNodeId: 'n-end',
    steps: [],
    startedAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  assert.equal(validExec.valid, true);
});

/* 3. Deduplication for Companies and Contacts */
test('company and contact deduplication normalize Iranian phones and emails', () => {
  const state = createSeedState();
  const company = state.companies[0];
  const companyDup = checkDuplicateCompany(state.companies, {
    website: `https://www.${company.domain}/pricing`,
  });
  assert.equal(companyDup.isDuplicate, true);

  const contact = state.contacts[0];
  const contactDup = checkDuplicateContact(state.contacts, {
    phone: `+98${contact.phone.slice(1)}`,
    email: contact.email.toUpperCase(),
  });
  assert.equal(contactDup.isDuplicate, true);
  assert.equal(contactDup.matchedContact?.id, contact.id);

  const uniqueContact = checkDuplicateContact(state.contacts, {
    phone: '09981234567',
    email: 'unique-person@example.org',
  });
  assert.equal(uniqueContact.isDuplicate, false);
});

/* 4. Multi-Currency Calculations (Zero Silent Conversion) */
test('multi-currency helpers forbid silent conversion and return null for mixed/zero totals', () => {
  assert.equal(isValidCurrencyCode('IRR'), true);
  assert.equal(isValidCurrencyCode('usd'), true);
  assert.equal(isValidCurrencyCode('TOMAN'), false);

  const sumIrr = addMoneySameCurrency(createMoney(100, 'IRR'), createMoney(250, 'IRR'));
  assert.deepEqual(sumIrr, { amount: 350, currency: 'IRR' });

  assert.throws(
    () => addMoneySameCurrency(createMoney(100, 'IRR'), createMoney(10, 'USD')),
    /Currency mismatch/
  );

  const mixed = sumMoneyByCurrency([createMoney(500, 'IRR'), createMoney(20, 'USD')]);
  assert.equal(mixed.mixedCurrencies, true);
  assert.equal(mixed.singleCurrencyTotal, null);
  assert.deepEqual(mixed.byCurrency, { IRR: 500, USD: 20 });

  assert.equal(divideMoney(createMoney(1000, 'USD'), 0), null);
  assert.deepEqual(divideMoney(createMoney(1000, 'USD'), 4), { amount: 250, currency: 'USD' });

  const state = createSeedState();
  state.opportunities.push({
    ...state.opportunities[0],
    id: 'opp-usd-test',
    stage: 'won',
    value: createMoney(500, 'USD'),
  });
  const kpis = computeDashboardKPIs(state);
  assert.equal(kpis.campaignRevenue, null);
  assert.equal(kpis.campaignRevenueByCurrency.mixedCurrencies, true);
  assert.equal(kpis.campaignRevenueByCurrency.byCurrency.USD, 500);
});

/* 5. Workflow Version Immutability */
test('saving workflow draft never mutates published version and publishing archives prior snapshot', () => {
  const state = createSeedState();
  const def = state.workflowDefinitions[0];
  const initialPublished = state.workflowVersions.find((v) => v.id === def.publishedVersionId)!;
  const originalLabel = initialPublished.nodes[0].label;

  const modifiedNodes = structuredClone(initialPublished.nodes);
  modifiedNodes[0].label = 'عنوان جدید پیش‌نویس';

  const draftResult = saveWorkflowDraft(
    state.workflowDefinitions,
    state.workflowVersions,
    def.id,
    modifiedNodes,
    initialPublished.edges,
    { changeSummary: 'ویرایش برچسب شروع', now: '2026-02-01T10:00:00.000Z', newVersionId: 'wfv-test-draft' }
  );

  const untouchedPublished = draftResult.versions.find((v) => v.id === initialPublished.id)!;
  assert.equal(untouchedPublished.status, 'published');
  assert.equal(untouchedPublished.nodes[0].label, originalLabel);
  assert.equal(draftResult.savedVersion.status, 'draft');
  assert.equal(draftResult.savedVersion.nodes[0].label, 'عنوان جدید پیش‌نویس');

  const pubResult = publishWorkflowVersion(
    draftResult.definitions,
    draftResult.versions,
    def.id,
    draftResult.savedVersion.id,
    { now: '2026-02-02T10:00:00.000Z' }
  );
  const oldAfterPublish = pubResult.versions.find((v) => v.id === initialPublished.id)!;
  const newAfterPublish = pubResult.versions.find((v) => v.id === draftResult.savedVersion.id)!;
  assert.equal(oldAfterPublish.status, 'archived');
  assert.equal(oldAfterPublish.nodes[0].label, originalLabel);
  assert.equal(newAfterPublish.status, 'published');
  assert.equal(newAfterPublish.publishedAt, '2026-02-02T10:00:00.000Z');

  const updatedDef = pubResult.definitions.find((d) => d.id === def.id)!;
  assert.equal(updatedDef.publishedVersionId, newAfterPublish.id);
  assert.equal(updatedDef.draftVersionId, null);
  assert.equal(getWorkflowVersionForEditing(updatedDef, pubResult.versions)?.id, newAfterPublish.id);
});

/* 6. Structured Workflow Conditions & JSON Schema Validation (NO eval) */
test('structured workflow conditions evaluate safely without eval and reject invalid schemas/fields', () => {
  const logic: WorkflowConditionGroup = {
    combinator: 'all',
    rules: [
      { id: 'r1', field: 'prospect.fit_score', operator: 'gte', value: 75 },
      { id: 'r2', field: 'reply.intent', operator: 'in', value: ['interested', 'requesting_demo'] },
    ],
  };
  assert.equal(validateWorkflowConditionGroup(logic).valid, true);
  assert.equal(
    evaluateWorkflowCondition(logic, { prospect: { fit_score: 82 }, reply: { intent: 'interested' } }),
    true
  );
  assert.equal(
    evaluateWorkflowCondition(logic, { prospect: { fit_score: 60 }, reply: { intent: 'interested' } }),
    false
  );

  const injectionAttempt: WorkflowConditionGroup = {
    combinator: 'all',
    rules: [{ id: 'bad', field: 'process.exit(1)', operator: 'eq', value: true }],
  };
  assert.equal(validateWorkflowConditionGroup(injectionAttempt).valid, false);
  assert.equal(evaluateWorkflowCondition(injectionAttempt, {}), false);

  assert.equal(
    validateJsonSchemaObject({
      type: 'object',
      properties: { summary: { type: 'string' } },
      required: ['missing_field'],
    }).valid,
    false
  );
});

/* 7. Campaign Enrollment & Multiple Tracking Numbers */
test('seed data links business units, supports multi-DID tracking numbers, and unifies B2C contacts', () => {
  const state = createSeedState();
  const unitIds = new Set(state.businessUnits.map((b) => b.id));
  assert.ok(unitIds.has(BU_JEYHANI_ART_ID));
  assert.ok(unitIds.has(BU_SOFTWARE_ID));
  assert.ok(unitIds.has(BU_GOLD_ID));

  const firstCamp = state.campaigns[0];
  const tracking = getCampaignTrackingNumbers(state, firstCamp.id);
  assert.ok(tracking.length >= 1);

  // Add a second tracking number to verify 1..N lookup and attribution
  state.trackingNumbers.push({
    id: 'tn-secondary-test',
    workspaceId: firstCamp.workspaceId,
    businessUnitId: firstCamp.businessUnitId,
    number: '021-91099988',
    normalizedNumber: '02191099988',
    label: 'خط دوم تبلیغات',
    provider: 'voip_simulated',
    campaignIds: [firstCamp.id],
    status: 'active',
    createdAt: '2026-01-01T00:00:00.000Z',
  });
  assert.ok(getCampaignTrackingNumbers(state, firstCamp.id).length >= 2);
  const attr2 = attributeIncomingCall(state, '09120001122', '021-91099988');
  assert.equal(attr2.attributionStatus, 'attributed');
  assert.equal(attr2.campaign?.id, firstCamp.id);
});

/* 8. Unknown Call Attribution */
test('unknown DID never guesses campaign attribution', () => {
  const state = createSeedState();
  const result = attributeIncomingCall(state, '09120009988', '021-55554444');
  assert.equal(result.attributionStatus, 'unknown');
  assert.equal(result.attributionModel, 'unknown');
  assert.equal(result.campaign, null);
  assert.equal(result.trackingNumber, null);
});

/* 9. localStorage v1 -> v2 Migration */
test('migrateV1ToV2 and loadOrMigrateState preserve demo data and upgrade all v1 entities', () => {
  const v1State: V1LikeState = {
    schemaVersion: 1,
    products: [
      {
        id: 'prod-rasana',
        name: 'پلتفرم رسانا',
        brand: 'Rasana',
        category: 'نرم‌افزار',
        type: 'software',
        readiness: 'ready',
        description: 'نرم‌افزار CRM',
        features: [],
        benefits: [],
        useCases: [],
        priceRangeLabel: '۱۲ میلیون تومان',
        unitPrice: 120_000_000,
        currency: 'تومان',
        paymentTerms: 'ماهانه',
        minOrder: '1',
        allowedDiscounts: '',
        targetIndustries: [],
        targetCountries: ['ایران'],
        idealBuyers: [],
        excludedBuyers: [],
        competitiveAdvantage: '',
        differentiators: [],
        forbiddenClaims: [],
        limitations: [],
        faqs: [],
        objections: [],
        assets: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    companies: [
      {
        id: 'comp-1',
        name: 'شرکت آلفا',
        domain: 'alpha.ir',
        website: 'https://alpha.ir',
        phone: '02188776655',
        email: 'hi@alpha.ir',
        industry: 'فناوری',
        businessType: 'B2B',
        size: '20',
        country: 'ایران',
        city: 'تهران',
        description: '',
        channels: [],
        socialProfiles: [],
        evidence: [],
        notes: [],
        createdAt: '2026-01-01T00:00:00.000Z',
        lastActivityAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    contacts: [
      {
        id: 'ct-1',
        companyId: 'comp-1',
        name: 'علی رضایی',
        role: 'مدیر',
        phone: '09121112233',
        email: 'ali@alpha.ir',
        isDecisionMaker: true,
        permissions: { sms: 'allowed', whatsapp: 'allowed', telegram: 'allowed', email: 'allowed', call: 'allowed' },
        doNotContact: false,
        preferredChannel: 'call',
        notes: '',
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    individuals: [
      {
        id: 'ind-99',
        name: 'مریم کاظمی',
        phone: '09129998877',
        email: 'maryam@example.com',
        city: 'شیراز',
        country: 'ایران',
        interest: 'میناکاری',
        source: 'Instagram',
        doNotContact: false,
        createdAt: '2026-01-02T00:00:00.000Z',
      },
    ],
    productMatches: [
      {
        id: 'pm-1',
        productId: 'prod-rasana',
        companyId: 'comp-1',
        fitScore: 88,
        breakdown: {
          industryFit: 90,
          productRelevance: 88,
          businessActivity: 85,
          buyingSignals: 88,
          contactQuality: 85,
          decisionMakerAvailability: 90,
        },
        qualificationStatus: 'qualified',
        reasons: [],
        positiveEvidence: [],
        missingEvidence: [],
        recommendedOffer: '',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    audiences: [],
    campaigns: [
      {
        id: 'camp-1',
        name: 'کمپین رسانا',
        productId: 'prod-rasana',
        audienceId: '',
        description: '',
        goal: 'دمو',
        type: 'demo_booking',
        market: 'ایران',
        status: 'active',
        dedicatedDid: '021-91094410',
        startDate: '2026-01-01',
        endDate: '2026-03-01',
        icp: {
          industries: [],
          businessType: 'B2B',
          companySize: '',
          geography: [],
          decisionMakerRoles: [],
          probableNeeds: [],
          positiveCriteria: [],
          negativeCriteria: [],
        },
        discovery: {
          sources: [{ id: 's1', label: 'Google', enabled: true, costEstimate: 100_000 }],
          keywords: ['CRM'],
          targetCount: 50,
          schedule: 'روزانه',
          costCap: 500_000,
        },
        qualificationWeights: {
          industryFit: 20,
          productRelevance: 25,
          businessActivity: 15,
          buyingSignals: 20,
          contactQuality: 10,
          decisionMakerAvailability: 10,
        },
        minQualifiedScore: 70,
        offer: { title: 'دمو', description: '', valueProposition: '', customerBenefit: '', cta: '', contactInfo: '', landingUrl: '' },
        kpi: {
          targetQualifiedProspects: 20,
          targetInboundCalls: 10,
          targetQualifiedInboundCalls: 6,
          targetMeetings: 5,
          targetSales: 2,
          targetRevenue: 240_000_000,
          maxBudget: 10_000_000,
          maxContactsPerDay: 20,
          maxAttempts: 3,
        },
        costs: { discovery: 100_000, ai: 200_000, communication: 150_000 },
        workflowId: 'wf-1',
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    enrollments: [
      {
        id: 'enr-1',
        campaignId: 'camp-1',
        companyId: 'comp-1',
        contactId: '',
        funnelStage: 'qualified',
        currentNodeId: 'n-1',
        status: 'active',
        fitScore: 88,
        lastTouchAt: '2026-01-01T00:00:00.000Z',
        attempts: 1,
        enrolledAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    workflows: [
      {
        id: 'wf-1',
        campaignId: 'camp-1',
        name: 'گردش کار رسانا',
        version: 1,
        status: 'active',
        nodes: [
          {
            id: 'n-cond',
            type: 'condition',
            label: 'شرط',
            subtitle: '',
            position: { x: 0, y: 0 },
            config: {
              general: { description: '', enabled: true },
              instructions: { prompt: '', variables: [] },
              inputs: { requiredVariables: [] },
              tools: { allowedTools: [] },
              conditions: { expression: 'prospect.fit_score >= 75' },
              outputs: { expectedSchema: '{ ok: boolean }' },
              scheduling: { windowStart: '09:00', windowEnd: '18:00', maxPerDay: 20, requireApproval: false },
              errorHandling: { onFailure: 'pause_for_review', maxRetries: 1, fallbackNotes: '' },
            },
          },
        ],
        edges: [],
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    executions: [
      {
        id: 'exec-1',
        workflowId: 'wf-1',
        campaignId: 'camp-1',
        companyId: 'comp-1',
        contactId: '',
        status: 'completed',
        currentNodeId: 'n-cond',
        steps: [],
        startedAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    agents: [
      {
        id: 'ag-1',
        name: 'research_agent',
        roleTitle: 'تحقیق',
        description: '',
        status: 'idle',
        enabled: true,
        permissionLevel: 'read_only',
        allowedTools: ['web_search'],
        allowedData: [],
        inputSchema: '{ company: string }',
        outputSchema: '{ summary: string }',
        dailyLimit: 50,
        usedToday: 5,
        instructions: '',
        lastRunAt: '2026-01-01T00:00:00.000Z',
        errorCount: 0,
      },
    ],
    agentRuns: [
      {
        id: 'run-1',
        agentId: 'ag-1',
        taskTitle: 'تحقیق',
        inputsSummary: '',
        outputSummary: '',
        status: 'completed',
        durationMs: 500,
        estimatedCost: 12000,
        actionsTaken: [],
        createdAt: '2026-01-01T00:00:00.000Z',
      },
    ],
    conversations: [
      {
        id: 'cv-1',
        companyId: 'comp-1',
        contactId: 'ct-1',
        campaignId: 'camp-1',
        channel: 'whatsapp',
        status: 'open',
        unreadCount: 1,
        messages: [
          {
            id: 'm-1',
            direction: 'inbound',
            channel: 'whatsapp',
            text: 'سلام',
            sentAt: '2026-01-01T10:00:00.000Z',
            deliveryStatus: 'read',
          },
        ],
        updatedAt: '2026-01-01T10:00:00.000Z',
      },
    ],
    calls: [
      {
        id: 'call-1',
        callerNumber: '09121112233',
        dialedDid: '021-91094410',
        companyId: 'comp-1',
        contactId: 'ct-1',
        campaignId: 'camp-1',
        productId: 'prod-rasana',
        attributionStatus: 'attributed',
        attributionModel: 'call_number',
        status: 'ended',
        durationSec: 120,
        isQualified: true,
        notes: '',
        isSimulated: true,
        startedAt: '2026-01-01T11:00:00.000Z',
      },
    ],
    opportunities: [
      {
        id: 'opp-1',
        title: 'قرارداد آلفا',
        companyId: 'comp-1',
        contactId: 'ct-1',
        productId: 'prod-rasana',
        campaignId: 'camp-1',
        sourceCallId: 'call-1',
        stage: 'won',
        value: 120_000_000,
        probability: 100,
        expectedCloseDate: '2026-02-01',
        assignedUser: 'owner',
        nextAction: '',
        notes: '',
        createdAt: '2026-01-01T11:30:00.000Z',
        updatedAt: '2026-01-01T11:30:00.000Z',
      },
    ],
    tasks: [],
    approvals: [],
    activities: [],
    integrations: [],
    analyticsEvents: [],
    settings: {
      workspaceName: 'Test Workspace',
      ownerName: 'Owner',
      ownerEmail: 'owner@example.com',
      attributionModel: 'call_number',
      globalDailyContactLimit: 100,
      quietHoursStart: '21:00',
      quietHoursEnd: '09:00',
      requireApprovalForOutreach: true,
      demoBannerVisible: true,
      globalDoNotContactList: [],
    },
  };

  const direct = migrateV1ToV2(v1State, '2026-01-10T00:00:00.000Z');
  assert.equal(direct.schemaVersion, SCHEMA_VERSION);
  assert.equal(direct.businessUnits.length, 3);
  // Verbatim numeric preservation — no silent x10 conversion
  assert.deepEqual(direct.products[0].unitPrice, { amount: 120_000_000, currency: 'IRR' });
  assert.equal(direct.products[0].businessUnitId, BU_SOFTWARE_ID);
  assert.equal(direct.contacts.some((c) => c.id === 'ind-99' && c.companyId === null), true);
  assert.equal(direct.enrollments[0].contactId, null);
  assert.equal(direct.campaigns[0].audienceId, null);
  assert.equal(direct.trackingNumbers.length, 1);
  assert.equal(direct.trackingNumbers[0].number, '021-91094410');
  assert.equal(direct.calls[0].sourceNumber, '09121112233');
  assert.equal(direct.calls[0].trackingNumberId, direct.trackingNumbers[0].id);
  assert.equal(direct.workflowDefinitions.length, 1);
  assert.equal(direct.workflowVersions.length, 1);
  assert.equal(direct.workflowVersions[0].status, 'published');
  assert.equal(direct.executions[0].workflowVersionId, direct.workflowVersions[0].id);
  assert.equal(direct.workflowVersions[0].nodes[0].config.conditions.logic.rules[0].operator, 'gte');
  assert.equal(direct.agents[0].inputSchema.type, 'object');
  assert.equal(direct.conversations[0].messages[0].receivedAt, '2026-01-01T10:00:00.000Z');

  // Verify loadOrMigrateState persists migrated v2 key in storage
  const storage = createMemoryStorage({ [LEGACY_STORAGE_KEY_V1]: JSON.stringify(v1State) });
  const loaded = loadOrMigrateState(storage);
  assert.equal(loaded.migratedFromV1, true);
  assert.equal(loaded.state.schemaVersion, SCHEMA_VERSION);
  assert.ok(storage.getItem(STORAGE_KEY_V2));
});

/* 10. Demo vs Production Mode Guards & ApiRepository Scaffold */
test('production mode blocks all simulated demo operations and ApiRepository performs no live fetches', async () => {
  const state = createSeedState();

  assert.throws(
    () => buildDiscoverySimulation('production', state, state.campaigns[0].id),
    DemoOperationBlockedError
  );
  assert.throws(
    () => buildSimulatedIncomingCall('production', state),
    DemoOperationBlockedError
  );
  assert.throws(
    () => buildSimulatedInboundReplyMessage('production', 'whatsapp', 'interested', 'سلام'),
    DemoOperationBlockedError
  );
  assert.throws(
    () => buildSimulatedAgentRun('production', state, state.agents[0].id),
    DemoOperationBlockedError
  );

  const apiRepo = new ApiRepository({ baseUrl: 'https://api.example.local/v1' });
  assert.equal(apiRepo.mode, 'production');
  assert.equal(apiRepo.source, 'api');
  assert.throws(() => apiRepo.loadState(), ApiNotImplementedError);
  await assert.rejects(() => apiRepo.products.list(), ApiNotImplementedError);
  await assert.rejects(() => apiRepo.workflows.listDefinitions(), ApiNotImplementedError);
});
