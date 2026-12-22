import type {
  ApplicationMode,
  CallRecord,
  Campaign,
  CampaignEnrollment,
  Company,
  Contact,
  Conversation,
  Opportunity,
  OpportunityStage,
  Product,
  ProductMatch,
  SalesEngineState,
  TaskItem,
  TrackingNumber,
  WorkflowDefinition,
  WorkflowEdgeModel,
  WorkflowExecution,
  WorkflowNodeModel,
  WorkflowVersion,
} from '../domain/models';

export interface ProductsRepository {
  list(): Promise<Product[]>;
  getById(id: string): Promise<Product | null>;
  save(product: Product): Promise<Product>;
  remove(id: string): Promise<void>;
}

export interface CampaignsRepository {
  list(): Promise<Campaign[]>;
  getById(id: string): Promise<Campaign | null>;
  create(campaign: Campaign, initialTrackingNumbers?: TrackingNumber[]): Promise<Campaign>;
  update(campaign: Campaign): Promise<Campaign>;
  updateStatus(id: string, status: Campaign['status']): Promise<Campaign | null>;
  listTrackingNumbers(campaignId?: string): Promise<TrackingNumber[]>;
  enroll(enrollment: CampaignEnrollment): Promise<CampaignEnrollment>;
  updateEnrollmentStage(id: string, stage: CampaignEnrollment['funnelStage']): Promise<void>;
}

export interface ProspectsRepository {
  listCompanies(): Promise<Company[]>;
  listContacts(options?: { companyId?: string | null; onlyIndividuals?: boolean }): Promise<Contact[]>;
  saveCompany(company: Company): Promise<Company>;
  saveContact(contact: Contact): Promise<Contact>;
  saveProductMatch(match: ProductMatch): Promise<ProductMatch>;
  toggleDoNotContact(contactId: string): Promise<Contact | null>;
}

export interface WorkflowsRepository {
  listDefinitions(): Promise<WorkflowDefinition[]>;
  listVersions(workflowId: string): Promise<WorkflowVersion[]>;
  saveDraft(
    workflowId: string,
    nodes: WorkflowNodeModel[],
    edges: WorkflowEdgeModel[],
    changeSummary?: string
  ): Promise<{ definition: WorkflowDefinition; version: WorkflowVersion }>;
  publishVersion(
    workflowId: string,
    versionId?: string,
    changeSummary?: string
  ): Promise<{ definition: WorkflowDefinition; version: WorkflowVersion }>;
  recordExecution(execution: WorkflowExecution): Promise<WorkflowExecution>;
}

export interface CallsRepository {
  list(): Promise<CallRecord[]>;
  listConversations(): Promise<Conversation[]>;
  recordCall(call: CallRecord): Promise<CallRecord>;
  updateCall(call: CallRecord): Promise<CallRecord>;
}

export interface SalesRepository {
  listOpportunities(): Promise<Opportunity[]>;
  createOpportunity(opportunity: Opportunity): Promise<Opportunity>;
  moveOpportunityStage(
    oppId: string,
    stage: OpportunityStage,
    lossReason?: string
  ): Promise<Opportunity | null>;
  listTasks(): Promise<TaskItem[]>;
  saveTask(task: TaskItem): Promise<TaskItem>;
  deleteTask(taskId: string): Promise<void>;
}

/**
 * Aggregated frontend repository contract decoupling UI/state from storage.
 */
export interface SalesEngineRepository {
  readonly mode: ApplicationMode;
  readonly source: 'mock' | 'api';
  loadState(): SalesEngineState;
  saveState(state: SalesEngineState): void;
  resetState(): SalesEngineState;
  products: ProductsRepository;
  campaigns: CampaignsRepository;
  prospects: ProspectsRepository;
  workflows: WorkflowsRepository;
  calls: CallsRepository;
  sales: SalesRepository;
}
