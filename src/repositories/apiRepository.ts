import { buildApiEndpointUrl, createApiClientConfig, type ApiClientConfig } from '../api/clientConfig';
import type { ApplicationMode, SalesEngineState } from '../domain/models';
import type { SalesEngineRepository } from './types';

export class ApiNotImplementedError extends Error {
  readonly endpoint: string;
  readonly method: string;

  constructor(method: string, endpoint: string) {
    super(
      `[ApiRepository] Backend endpoint not implemented yet: ${method} ${endpoint}. ` +
      'Connect the Python/FastAPI backend before enabling production API persistence.'
    );
    this.name = 'ApiNotImplementedError';
    this.method = method;
    this.endpoint = endpoint;
  }
}

/**
 * Typed scaffold prepared for the future Python/FastAPI backend.
 * Deliberately performs NO live network requests and NEVER falls back to mock data.
 */
export class ApiRepository implements SalesEngineRepository {
  readonly mode: ApplicationMode = 'production';
  readonly source = 'api' as const;
  readonly config: ApiClientConfig;

  constructor(config?: Partial<ApiClientConfig>) {
    this.config = createApiClientConfig({ ...config, mode: 'production' });
  }

  private notImplemented(method: string, path: string): never {
    throw new ApiNotImplementedError(method, buildApiEndpointUrl(this.config, path));
  }

  loadState(): SalesEngineState {
    return this.notImplemented('GET', '/state/bootstrap');
  }

  saveState(): void {
    this.notImplemented('PUT', '/state/snapshot');
  }

  resetState(): SalesEngineState {
    return this.notImplemented('POST', '/state/reset');
  }

  products: SalesEngineRepository['products'] = {
    list: async () => this.notImplemented('GET', '/products'),
    getById: async (id) => this.notImplemented('GET', `/products/${id}`),
    save: async () => this.notImplemented('POST', '/products'),
    remove: async (id) => this.notImplemented('DELETE', `/products/${id}`),
  };

  campaigns: SalesEngineRepository['campaigns'] = {
    list: async () => this.notImplemented('GET', '/campaigns'),
    getById: async (id) => this.notImplemented('GET', `/campaigns/${id}`),
    create: async () => this.notImplemented('POST', '/campaigns'),
    update: async (campaign) => this.notImplemented('PUT', `/campaigns/${campaign.id}`),
    updateStatus: async (id) => this.notImplemented('PATCH', `/campaigns/${id}/status`),
    listTrackingNumbers: async () => this.notImplemented('GET', '/tracking-numbers'),
    enroll: async (e) => this.notImplemented('POST', `/campaigns/${e.campaignId}/enrollments`),
    updateEnrollmentStage: async (id) => this.notImplemented('PATCH', `/enrollments/${id}/stage`),
  };

  prospects: SalesEngineRepository['prospects'] = {
    listCompanies: async () => this.notImplemented('GET', '/companies'),
    listContacts: async () => this.notImplemented('GET', '/contacts'),
    saveCompany: async () => this.notImplemented('POST', '/companies'),
    saveContact: async () => this.notImplemented('POST', '/contacts'),
    saveProductMatch: async () => this.notImplemented('POST', '/product-matches'),
    toggleDoNotContact: async (contactId) => this.notImplemented('PATCH', `/contacts/${contactId}/dnc`),
  };

  workflows: SalesEngineRepository['workflows'] = {
    listDefinitions: async () => this.notImplemented('GET', '/workflows'),
    listVersions: async (workflowId) => this.notImplemented('GET', `/workflows/${workflowId}/versions`),
    saveDraft: async (workflowId) => this.notImplemented('PUT', `/workflows/${workflowId}/draft`),
    publishVersion: async (workflowId) => this.notImplemented('POST', `/workflows/${workflowId}/publish`),
    recordExecution: async (e) =>
      this.notImplemented('POST', `/workflows/${e.workflowDefinitionId}/executions`),
  };

  calls: SalesEngineRepository['calls'] = {
    list: async () => this.notImplemented('GET', '/calls'),
    listConversations: async () => this.notImplemented('GET', '/conversations'),
    recordCall: async () => this.notImplemented('POST', '/calls'),
    updateCall: async (call) => this.notImplemented('PUT', `/calls/${call.id}`),
  };

  sales: SalesEngineRepository['sales'] = {
    listOpportunities: async () => this.notImplemented('GET', '/opportunities'),
    createOpportunity: async () => this.notImplemented('POST', '/opportunities'),
    moveOpportunityStage: async (oppId) => this.notImplemented('PATCH', `/opportunities/${oppId}/stage`),
    listTasks: async () => this.notImplemented('GET', '/tasks'),
    saveTask: async () => this.notImplemented('POST', '/tasks'),
    deleteTask: async (taskId) => this.notImplemented('DELETE', `/tasks/${taskId}`),
  };
}
