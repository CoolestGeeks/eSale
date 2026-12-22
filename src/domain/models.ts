export type ApplicationMode = 'demo' | 'production';

export type PageId =
  | 'dashboard'
  | 'products'
  | 'campaigns'
  | 'prospects'
  | 'audiences'
  | 'inbox'
  | 'calls'
  | 'pipeline'
  | 'tasks'
  | 'agents'
  | 'analytics'
  | 'approvals'
  | 'integrations'
  | 'settings';

/* -------------------------------------------------------------------------- */
/* Core Primitives: Money, Target Type, JSON Schema                            */
/* -------------------------------------------------------------------------- */

export interface Money {
  amount: number;
  /** Standard ISO 4217 currency code (e.g. 'IRR', 'USD', 'EUR'). */
  currency: string;
}

export type TargetType = 'company' | 'individual';

export type JsonSchemaType =
  | 'string'
  | 'number'
  | 'integer'
  | 'boolean'
  | 'object'
  | 'array'
  | 'null';

export interface JsonSchemaProperty {
  type: JsonSchemaType;
  description?: string;
  enum?: (string | number | boolean)[];
  items?: JsonSchemaProperty;
  properties?: Record<string, JsonSchemaProperty>;
  required?: string[];
}

export interface JsonSchemaObject {
  type: 'object';
  title?: string;
  description?: string;
  properties: Record<string, JsonSchemaProperty>;
  required: string[];
  additionalProperties?: boolean;
}

/* -------------------------------------------------------------------------- */
/* Workspace & Business Units                                                  */
/* -------------------------------------------------------------------------- */

export interface Workspace {
  id: string;
  name: string;
  slug: string;
  defaultCurrency: string;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

export interface BusinessUnit {
  id: string;
  workspaceId: string;
  name: string;
  slug: string;
  description: string;
  defaultCurrency: string;
  status: 'active' | 'archived';
  createdAt: string;
  updatedAt: string;
}

/* -------------------------------------------------------------------------- */
/* Products                                                                    */
/* -------------------------------------------------------------------------- */

export type ProductType = 'physical' | 'digital' | 'software' | 'service';
export type ProductReadiness = 'draft' | 'needs_review' | 'ready' | 'archived';

export interface ProductFAQ {
  id: string;
  question: string;
  answer: string;
  verified: boolean;
}

export interface ProductAsset {
  id: string;
  title: string;
  type: 'catalog' | 'demo_link' | 'presentation' | 'video' | 'landing_page' | 'image';
  url: string;
  sizeLabel?: string;
}

export interface ProductObjection {
  id: string;
  objection: string;
  response: string;
}

export interface Product {
  id: string;
  workspaceId: string;
  businessUnitId: string;
  name: string;
  brand: string;
  category: string;
  type: ProductType;
  readiness: ProductReadiness;
  description: string;
  features: string[];
  benefits: string[];
  useCases: string[];
  /** Display-only marketing price label; never used in numeric calculations. */
  priceRangeLabel: string;
  unitPrice: Money;
  paymentTerms: string;
  minOrder: string;
  allowedDiscounts: string;
  wholesaleTerms?: string;
  targetIndustries: string[];
  targetCountries: string[];
  idealBuyers: string[];
  excludedBuyers: string[];
  competitiveAdvantage: string;
  differentiators: string[];
  forbiddenClaims: string[];
  limitations: string[];
  faqs: ProductFAQ[];
  objections: ProductObjection[];
  assets: ProductAsset[];
  createdAt: string;
  updatedAt: string;
}

/* -------------------------------------------------------------------------- */
/* Companies & Unified Contacts (B2B + B2C)                                    */
/* -------------------------------------------------------------------------- */

export type VerificationStatus = 'verified' | 'estimated' | 'unknown';

export interface ResearchEvidence {
  id: string;
  finding: string;
  source: string;
  collectedAt: string;
  confidence: number; // 0..100
  verificationStatus: VerificationStatus;
}

export interface Company {
  id: string;
  name: string;
  domain: string; // normalized identifier
  website: string;
  phone: string; // normalized identifier
  email: string;
  industry: string;
  businessType: 'B2B' | 'B2C' | 'Hybrid';
  size: string;
  country: string;
  city: string;
  description: string;
  channels: string[];
  socialProfiles: string[];
  evidence: ResearchEvidence[];
  notes: string[];
  createdAt: string;
  lastActivityAt: string;
}

export interface ChannelPermission {
  sms: 'allowed' | 'restricted' | 'opted_out';
  whatsapp: 'allowed' | 'restricted' | 'opted_out';
  telegram: 'allowed' | 'restricted' | 'opted_out';
  email: 'allowed' | 'restricted' | 'opted_out';
  call: 'allowed' | 'restricted' | 'opted_out';
}

/**
 * Canonical person/contact entity for both B2B and B2C.
 * - companyId !== null  -> contact belongs to a B2B Company
 * - companyId === null  -> independent B2C individual prospect
 */
export interface Contact {
  id: string;
  companyId: string | null;
  name: string;
  role: string;
  phone: string;
  email: string;
  city?: string;
  country?: string;
  interest?: string;
  source?: string;
  isDecisionMaker: boolean;
  permissions: ChannelPermission;
  doNotContact: boolean;
  preferredChannel: 'call' | 'whatsapp' | 'telegram' | 'email' | 'sms';
  notes: string;
  createdAt: string;
  updatedAt?: string;
}

export interface ScoreBreakdown {
  industryFit: number;
  productRelevance: number;
  businessActivity: number;
  buyingSignals: number;
  contactQuality: number;
  decisionMakerAvailability: number;
}

export type QualificationStatus = 'qualified' | 'review_required' | 'disqualified';

export interface ProductMatch {
  id: string;
  productId: string;
  targetType: TargetType;
  companyId: string | null;
  contactId: string | null;
  fitScore: number;
  breakdown: ScoreBreakdown;
  qualificationStatus: QualificationStatus;
  reasons: string[];
  positiveEvidence: string[];
  missingEvidence: string[];
  recommendedOffer: string;
  updatedAt: string;
}

export interface Audience {
  id: string;
  name: string;
  productId: string;
  description: string;
  businessModel: 'B2B' | 'B2C' | 'Both';
  industries: string[];
  locations: string[];
  companySize: string;
  decisionMakerRoles: string[];
  positiveCriteria: string[];
  negativeCriteria: string[];
  estimatedSize: number;
  matchedCompanyIds: string[];
  createdAt: string;
}

/* -------------------------------------------------------------------------- */
/* Tracking Numbers (Telephony)                                                */
/* -------------------------------------------------------------------------- */

export interface TrackingNumber {
  id: string;
  workspaceId: string;
  businessUnitId: string;
  number: string; // display format (LTR), e.g. '021-91094410'
  normalizedNumber: string; // normalized digits, e.g. '02191094410'
  label: string;
  provider: string;
  /** Supports multiple numbers per campaign and shared/routed numbers across campaigns. */
  campaignIds: string[];
  status: 'active' | 'inactive';
  createdAt: string;
}

/* -------------------------------------------------------------------------- */
/* Campaigns & Enrollments                                                     */
/* -------------------------------------------------------------------------- */

export type CampaignStatus = 'draft' | 'pending_approval' | 'active' | 'paused' | 'completed';

export interface QualificationWeights {
  industryFit: number;
  productRelevance: number;
  businessActivity: number;
  buyingSignals: number;
  contactQuality: number;
  decisionMakerAvailability: number;
}

export interface DiscoverySourceConfig {
  id: string;
  label: string;
  enabled: boolean;
  costEstimate: Money;
}

export interface Campaign {
  id: string;
  workspaceId: string;
  businessUnitId: string;
  name: string;
  productId: string;
  audienceId?: string | null;
  description: string;
  goal: string;
  type: 'inbound_calls' | 'demo_booking' | 'wholesale_outreach' | 'awareness';
  market: string;
  status: CampaignStatus;
  /** References TrackingNumber.id values (supports 1..N phone numbers per campaign). */
  trackingNumberIds: string[];
  startDate: string;
  endDate: string;
  icp: {
    industries: string[];
    businessType: 'B2B' | 'B2C' | 'Both';
    companySize: string;
    geography: string[];
    decisionMakerRoles: string[];
    probableNeeds: string[];
    positiveCriteria: string[];
    negativeCriteria: string[];
  };
  discovery: {
    sources: DiscoverySourceConfig[];
    keywords: string[];
    targetCount: number;
    schedule: string;
    costCap: Money;
  };
  qualificationWeights: QualificationWeights;
  minQualifiedScore: number;
  offer: {
    title: string;
    description: string;
    valueProposition: string;
    customerBenefit: string;
    cta: string;
    contactInfo: string;
    landingUrl: string;
  };
  kpi: {
    targetQualifiedProspects: number;
    targetInboundCalls: number;
    targetQualifiedInboundCalls: number;
    targetMeetings: number;
    targetSales: number;
    targetRevenue: Money;
    maxBudget: Money;
    maxContactsPerDay: number;
    maxAttempts: number;
  };
  costs: {
    discovery: Money;
    ai: Money;
    communication: Money;
  };
  workflowId: string;
  createdAt: string;
  updatedAt: string;
}

export type FunnelStage =
  | 'discovered'
  | 'researched'
  | 'qualified'
  | 'approved'
  | 'entered_campaign'
  | 'initial_outreach'
  | 'follow_up'
  | 'responded'
  | 'interested'
  | 'sales_handoff'
  | 'disqualified'
  | 'opted_out';

export interface CampaignEnrollment {
  id: string;
  campaignId: string;
  targetType: TargetType;
  companyId: string | null;
  /** Optional primary contact for company enrollments; required for individual enrollments. */
  contactId: string | null;
  funnelStage: FunnelStage;
  currentNodeId: string;
  status: 'active' | 'waiting_approval' | 'paused' | 'completed' | 'opted_out';
  fitScore: number;
  lastTouchAt: string;
  attempts: number;
  enrolledAt: string;
}

/* -------------------------------------------------------------------------- */
/* Workflows: Definition / Immutable Versions / Structured Conditions          */
/* -------------------------------------------------------------------------- */

export type WorkflowNodeType =
  | 'start'
  | 'discovery'
  | 'research'
  | 'qualification'
  | 'human_review'
  | 'ai_agent'
  | 'communication'
  | 'wait'
  | 'condition'
  | 'sales_handoff'
  | 'end';

export type ConditionOperator =
  | 'eq'
  | 'neq'
  | 'gt'
  | 'gte'
  | 'lt'
  | 'lte'
  | 'contains'
  | 'exists'
  | 'in';

export interface WorkflowConditionRule {
  id: string;
  field: string;
  operator: ConditionOperator;
  value?: string | number | boolean | (string | number)[];
}

export interface WorkflowConditionGroup {
  combinator: 'all' | 'any';
  rules: WorkflowConditionRule[];
}

export interface WorkflowNodeConfig {
  general: {
    description: string;
    ownerRole?: string;
    enabled: boolean;
  };
  instructions: {
    prompt: string;
    variables: string[];
  };
  inputs: {
    requiredVariables: string[];
  };
  tools: {
    allowedTools: string[];
    agentId?: string;
    channel?: 'sms' | 'whatsapp' | 'telegram' | 'email';
    waitDuration?: string;
    sources?: string[];
  };
  conditions: {
    logic: WorkflowConditionGroup;
    trueLabel?: string;
    falseLabel?: string;
    threshold?: number;
  };
  outputs: {
    expectedSchema: JsonSchemaObject;
    saveToField?: string;
  };
  scheduling: {
    windowStart: string;
    windowEnd: string;
    maxPerDay: number;
    requireApproval: boolean;
  };
  errorHandling: {
    onFailure: 'retry' | 'pause_for_review' | 'skip' | 'route_error';
    maxRetries: number;
    fallbackNotes: string;
  };
}

export interface WorkflowNodeModel {
  id: string;
  type: WorkflowNodeType;
  label: string;
  subtitle: string;
  position: { x: number; y: number };
  config: WorkflowNodeConfig;
}

export interface WorkflowEdgeModel {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
  label?: string;
}

export interface WorkflowDefinition {
  id: string;
  campaignId: string;
  name: string;
  status: 'draft' | 'active' | 'paused';
  draftVersionId: string | null;
  publishedVersionId: string | null;
  updatedAt: string;
}

export type WorkflowVersionStatus = 'draft' | 'published' | 'archived';

export interface WorkflowVersion {
  id: string;
  workflowId: string;
  versionNumber: number;
  nodes: WorkflowNodeModel[];
  edges: WorkflowEdgeModel[];
  status: WorkflowVersionStatus;
  createdAt: string;
  publishedAt: string | null;
  changeSummary?: string;
}

export type ExecutionStatus =
  | 'waiting'
  | 'running'
  | 'completed'
  | 'failed'
  | 'needs_approval'
  | 'skipped';

export interface NodeExecution {
  nodeId: string;
  nodeLabel: string;
  nodeType: WorkflowNodeType;
  status: ExecutionStatus;
  inputSnapshot: string;
  reasoningSummary: string;
  outputJson: string;
  decisionResult?: string;
  selectedBranch?: string;
  startedAt: string;
  finishedAt?: string;
}

export interface WorkflowExecution {
  id: string;
  workflowDefinitionId: string;
  workflowVersionId: string;
  campaignId: string;
  targetType: TargetType;
  companyId: string | null;
  contactId: string | null;
  status: ExecutionStatus;
  currentNodeId: string;
  steps: NodeExecution[];
  startedAt: string;
  updatedAt: string;
}

/* -------------------------------------------------------------------------- */
/* Structured Agent Contracts                                                  */
/* -------------------------------------------------------------------------- */

export type AgentStatus =
  | 'idle'
  | 'running'
  | 'waiting_approval'
  | 'completed'
  | 'failed'
  | 'disabled';

export interface AgentToolDefinition {
  id: string;
  name: string;
  description: string;
  permission: 'read' | 'write' | 'execute';
  requiresApproval: boolean;
}

export interface Agent {
  id: string;
  name: string;
  roleTitle: string;
  description: string;
  status: AgentStatus;
  enabled: boolean;
  permissionLevel: 'read_only' | 'draft_only' | 'supervised_execute';
  allowedTools: string[];
  toolDefinitions: AgentToolDefinition[];
  allowedData: string[];
  inputSchema: JsonSchemaObject;
  outputSchema: JsonSchemaObject;
  timeoutMs: number;
  maxAttempts: number;
  maxTokens: number;
  maxCost: Money;
  dailyLimit: number;
  usedToday: number;
  instructions: string;
  lastRunAt: string;
  errorCount: number;
}

export interface AgentRun {
  id: string;
  agentId: string;
  campaignId?: string | null;
  companyId?: string | null;
  contactId?: string | null;
  taskTitle: string;
  inputsSummary: string;
  outputSummary: string;
  status: 'completed' | 'running' | 'waiting_approval' | 'failed';
  durationMs: number;
  estimatedCost: Money;
  actionsTaken: string[];
  errorMessage?: string;
  createdAt: string;
}

/* -------------------------------------------------------------------------- */
/* Communications & Telephony                                                  */
/* -------------------------------------------------------------------------- */

export type ReplyIntent =
  | 'interested'
  | 'asking_details'
  | 'requesting_price'
  | 'requesting_demo'
  | 'not_interested'
  | 'wrong_contact'
  | 'referral'
  | 'opt_out'
  | 'unclear';

export interface Message {
  id: string;
  providerMessageId?: string | null;
  providerConversationId?: string | null;
  idempotencyKey?: string | null;
  direction: 'outbound' | 'inbound';
  channel: 'whatsapp' | 'telegram' | 'email' | 'sms';
  text: string;
  sentAt: string;
  receivedAt?: string | null;
  deliveryStatus: 'queued' | 'sent' | 'delivered' | 'read' | 'failed';
  errorCode?: string | null;
  replyIntent?: ReplyIntent;
  approvalRequired?: boolean;
  approved?: boolean;
}

export interface Conversation {
  id: string;
  targetType: TargetType;
  companyId: string | null;
  contactId: string;
  campaignId: string;
  channel: 'whatsapp' | 'telegram' | 'email' | 'sms';
  status: 'open' | 'awaiting_reply' | 'needs_review' | 'handed_off' | 'closed' | 'opted_out';
  lastIntent?: ReplyIntent;
  unreadCount: number;
  messages: Message[];
  updatedAt: string;
}

export type CallOutcome =
  | 'unqualified'
  | 'interested'
  | 'demo_requested'
  | 'price_requested'
  | 'follow_up_required'
  | 'negotiation'
  | 'won'
  | 'lost';

export type CallDirection = 'inbound' | 'outbound';

export type AttributionModel = 'call_number' | 'first_touch' | 'last_touch' | 'unknown';

export interface CallRecord {
  id: string;
  providerCallId?: string | null;
  providerEventId?: string | null;
  callDirection: CallDirection;
  sourceNumber: string; // LTR
  destinationNumber: string; // LTR
  dialedDid: string; // LTR
  trackingNumberId?: string | null;
  targetType?: TargetType | null;
  companyId?: string | null;
  contactId?: string | null;
  campaignId?: string | null;
  productId?: string | null;
  attributionStatus: 'attributed' | 'unknown';
  attributionModel: AttributionModel;
  status: 'ringing' | 'answered' | 'missed' | 'ended';
  durationSec: number;
  isQualified: boolean;
  outcome?: CallOutcome;
  notes: string;
  isSimulated: boolean;
  startedAt: string;
  ringStartedAt?: string | null;
  answeredAt?: string | null;
  endedAt?: string | null;
  hangupCause?: string | null;
}

/* -------------------------------------------------------------------------- */
/* Sales Pipeline, Tasks, Approvals, Activity, Integrations, Analytics         */
/* -------------------------------------------------------------------------- */

export type OpportunityStage =
  | 'new_opportunity'
  | 'contacted'
  | 'qualified'
  | 'demo_requested'
  | 'quote_requested'
  | 'negotiation'
  | 'won'
  | 'lost';

export interface Opportunity {
  id: string;
  title: string;
  targetType: TargetType;
  companyId: string | null;
  contactId: string | null;
  productId: string;
  campaignId?: string | null;
  sourceCallId?: string | null;
  stage: OpportunityStage;
  value: Money;
  probability: number; // 0..100
  expectedCloseDate: string;
  assignedUser: string;
  nextAction: string;
  lossReason?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  type: 'call' | 'demo' | 'catalog' | 'quote' | 'follow_up' | 'review' | 'missed_call';
  companyId?: string | null;
  contactId?: string | null;
  campaignId?: string | null;
  opportunityId?: string | null;
  dueDate: string;
  priority: 'high' | 'medium' | 'low';
  status: 'todo' | 'in_progress' | 'done';
  assignedUser: string;
  createdAt: string;
}

export type ApprovalType =
  | 'campaign_approval'
  | 'audience_approval'
  | 'message_approval'
  | 'agent_decision'
  | 'budget_approval'
  | 'product_review';

export interface ApprovalItem {
  id: string;
  type: ApprovalType;
  title: string;
  requester: string;
  campaignId?: string | null;
  productId?: string | null;
  companyId?: string | null;
  contactId?: string | null;
  description: string;
  proposedInput: string;
  proposedOutput: string;
  status: 'pending' | 'approved' | 'rejected' | 'changes_requested';
  decisionNote?: string;
  requestedAt: string;
  decidedAt?: string;
}

export interface ActivityEvent {
  id: string;
  type:
    | 'product'
    | 'campaign'
    | 'workflow'
    | 'prospect'
    | 'approval'
    | 'message'
    | 'call'
    | 'opportunity'
    | 'task'
    | 'agent'
    | 'system';
  title: string;
  description: string;
  companyId?: string | null;
  contactId?: string | null;
  campaignId?: string | null;
  productId?: string | null;
  timestamp: string;
}

export interface Integration {
  id: string;
  name: string;
  category: 'voip' | 'messaging' | 'discovery' | 'ai' | 'crm';
  description: string;
  status: 'connected' | 'degraded' | 'disconnected' | 'suspended';
  mode: 'demo_simulated' | 'sandbox';
  lastSyncAt: string;
  dailyQuota: string;
  enabled: boolean;
}

export interface AnalyticsEvent {
  id: string;
  type:
    | 'company_discovered'
    | 'prospect_qualified'
    | 'message_sent'
    | 'message_replied'
    | 'inbound_call'
    | 'qualified_call'
    | 'missed_call'
    | 'demo_requested'
    | 'opportunity_created'
    | 'opportunity_won'
    | 'opportunity_lost';
  campaignId?: string | null;
  productId?: string | null;
  companyId?: string | null;
  contactId?: string | null;
  value?: Money | null;
  date: string; // YYYY-MM-DD
}

export interface AppSettings {
  workspaceName: string;
  ownerName: string;
  ownerEmail: string;
  attributionModel: 'call_number' | 'first_touch' | 'last_touch';
  globalDailyContactLimit: number;
  quietHoursStart: string;
  quietHoursEnd: string;
  requireApprovalForOutreach: boolean;
  demoBannerVisible: boolean;
  globalDoNotContactList: string[];
}

export interface SalesEngineState {
  schemaVersion: number;
  workspaces: Workspace[];
  businessUnits: BusinessUnit[];
  products: Product[];
  companies: Company[];
  /** Unified B2B (companyId != null) and B2C (companyId == null) contacts. */
  contacts: Contact[];
  productMatches: ProductMatch[];
  audiences: Audience[];
  trackingNumbers: TrackingNumber[];
  campaigns: Campaign[];
  enrollments: CampaignEnrollment[];
  workflowDefinitions: WorkflowDefinition[];
  workflowVersions: WorkflowVersion[];
  executions: WorkflowExecution[];
  agents: Agent[];
  agentRuns: AgentRun[];
  conversations: Conversation[];
  calls: CallRecord[];
  opportunities: Opportunity[];
  tasks: TaskItem[];
  approvals: ApprovalItem[];
  activities: ActivityEvent[];
  integrations: Integration[];
  analyticsEvents: AnalyticsEvent[];
  settings: AppSettings;
}
