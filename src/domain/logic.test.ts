import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attributeIncomingCall,
  calculateQualificationScore,
  checkDuplicateCompany,
  computeDashboardKPIs,
  createDefaultNodeConfig,
  determineQualificationStatus,
  getPrimaryCampaignDid,
  getWorkflowVersionForEditing,
  normalizeDomain,
  normalizePhone,
  safeDivide,
  safeRatioPercent,
  validateWorkflow,
} from './logic';
import { findInvalidVariables } from './variables';
import { createSeedState } from '../mock/seedData';

test('normalizeDomain strips protocol, www, and paths', () => {
  assert.equal(normalizeDomain('https://www.Example-Shop.ir/contact?ref=1'), 'example-shop.ir');
  assert.equal(normalizeDomain('http://gallery.ir/'), 'gallery.ir');
});

test('normalizePhone normalizes Iranian country code prefixes', () => {
  assert.equal(normalizePhone('+98 912 345 6789'), '09123456789');
  assert.equal(normalizePhone('0098-21-88776655'), '02188776655');
  assert.equal(normalizePhone('021 9109 4410'), '02191094410');
});

test('checkDuplicateCompany catches duplicates by domain, phone, or email — not name alone', () => {
  const state = createSeedState();
  const first = state.companies[0];

  const byDomain = checkDuplicateCompany(state.companies, {
    website: `https://www.${first.domain}/about`,
  });
  assert.equal(byDomain.isDuplicate, true);
  assert.equal(byDomain.matchedCompany?.id, first.id);
  assert.ok(byDomain.matchedBy.includes('domain'));

  const byPhone = checkDuplicateCompany(state.companies, {
    phone: `+98${first.phone.slice(1)}`,
  });
  assert.equal(byPhone.isDuplicate, true);
  assert.ok(byPhone.matchedBy.includes('phone'));

  const nonDuplicate = checkDuplicateCompany(state.companies, {
    domain: 'brand-new-unique-company.ir',
    phone: '09990001122',
    email: 'hello@brand-new-unique-company.ir',
  });
  assert.equal(nonDuplicate.isDuplicate, false);
  assert.equal(nonDuplicate.matchedCompany, null);
});

test('calculateQualificationScore computes weighted score and status threshold', () => {
  const score = calculateQualificationScore({
    industryFit: 90,
    productRelevance: 95,
    businessActivity: 80,
    buyingSignals: 85,
    contactQuality: 70,
    decisionMakerAvailability: 80,
  });
  assert.ok(score >= 84 && score <= 87);
  assert.equal(determineQualificationStatus(score, 75), 'qualified');
  assert.equal(determineQualificationStatus(60, 75), 'review_required');
  assert.equal(determineQualificationStatus(40, 75), 'disqualified');
});

test('zero denominator returns null (rendered as N/A, never 0)', () => {
  assert.equal(safeDivide(500000, 0), null);
  assert.equal(safeRatioPercent(5, 0), null);

  const emptyState = createSeedState();
  emptyState.calls = [];
  emptyState.opportunities = [];
  const kpis = computeDashboardKPIs(emptyState);
  assert.equal(kpis.costPerQualifiedCall, null);
  assert.equal(kpis.callToSaleConversion, null);
  assert.equal(kpis.qualifiedCallRate, null);
});

test('attributeIncomingCall attributes by DID and never guesses unknown campaign', () => {
  const state = createSeedState();
  const camp = state.campaigns[0];
  const contact = state.contacts.find((c) => c.companyId === state.companies[0].id)!;

  const did = getPrimaryCampaignDid(state, camp.id);
  const matched = attributeIncomingCall(state, contact.phone, did);
  assert.equal(matched.attributionStatus, 'attributed');
  assert.equal(matched.campaign?.id, camp.id);
  assert.equal(matched.contact?.id, contact.id);

  const unknownDid = attributeIncomingCall(state, '09120009988', '02199998888');
  assert.equal(unknownDid.attributionStatus, 'unknown');
  assert.equal(unknownDid.campaign, null);
});

test('findInvalidVariables flags unregistered template variables', () => {
  assert.deepEqual(
    findInvalidVariables('سلام {{contact.name}} از {{company.name}} برای {{product.name}}'),
    []
  );
  assert.deepEqual(
    findInvalidVariables('متغیر {{company.unknown_field}} و {{foo.bar}}'),
    ['company.unknown_field', 'foo.bar']
  );
});

test('validateWorkflow detects missing start, disconnected nodes, and invalid variables', () => {
  const state = createSeedState();
  const wfDef = state.workflowDefinitions[0];
  const wf = getWorkflowVersionForEditing(wfDef, state.workflowVersions)!;
  const initialErrors = validateWorkflow(wf).filter((i) => i.severity === 'error');
  assert.equal(initialErrors.length, 0);

  const broken = structuredClone(wf);
  broken.nodes = broken.nodes.filter((n) => n.type !== 'start');
  broken.nodes.push({
    id: 'orphan-node',
    type: 'communication',
    label: 'پیام تست بدون کانال',
    subtitle: '',
    position: { x: 0, y: 0 },
    config: {
      ...createDefaultNodeConfig('communication'),
      instructions: { prompt: 'سلام {{invalid.token}}', variables: [] },
      tools: { allowedTools: [], channel: undefined },
    },
  });

  const issues = validateWorkflow(broken);
  assert.ok(issues.some((i) => i.id === 'missing-start'));
  assert.ok(issues.some((i) => i.id === 'orphan-in-orphan-node'));
  assert.ok(issues.some((i) => i.id === 'comm-channel-orphan-node'));
  assert.ok(issues.some((i) => i.id === 'invalid-vars-orphan-node'));
});

test('dashboard KPIs reflect won opportunity revenue dynamically', () => {
  const state = createSeedState();
  const before = computeDashboardKPIs(state);
  const openOpp = state.opportunities.find((o) => o.stage !== 'won' && o.stage !== 'lost')!;
  openOpp.stage = 'won';
  const after = computeDashboardKPIs(state);
  assert.equal(after.wonDeals, before.wonDeals + 1);
  assert.ok(before.campaignRevenue && after.campaignRevenue);
  assert.equal(after.campaignRevenue.currency, before.campaignRevenue.currency);
  assert.equal(after.campaignRevenue.amount, before.campaignRevenue.amount + openOpp.value.amount);
});
