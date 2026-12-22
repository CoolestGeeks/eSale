import type {
  ApplicationMode,
  SalesEngineState,
} from '../domain/models';
import {
  isV1State,
  isValidV2State,
  LEGACY_STORAGE_KEY_V1,
  migrateV1ToV2,
  STORAGE_KEY_V2,
} from '../domain/migration';
import { publishWorkflowVersion, saveWorkflowDraft } from '../domain/logic';
import { createSeedState } from '../mock/seedData';
import type { SalesEngineRepository } from './types';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getBrowserLocalStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

export interface LoadStateWithMigrationResult {
  state: SalesEngineState;
  migratedFromV1: boolean;
}

/**
 * Loads business state from storage, automatically migrating v1 -> v2 without
 * losing existing user/demo records.
 */
export function loadOrMigrateState(storage: StorageLike | null): LoadStateWithMigrationResult {
  if (!storage) {
    return { state: createSeedState(), migratedFromV1: false };
  }

  try {
    const rawV2 = storage.getItem(STORAGE_KEY_V2);
    if (rawV2) {
      const parsedV2: unknown = JSON.parse(rawV2);
      if (isValidV2State(parsedV2)) {
        return { state: parsedV2, migratedFromV1: false };
      }
    }

    const rawV1 = storage.getItem(LEGACY_STORAGE_KEY_V1);
    if (rawV1) {
      const parsedV1: unknown = JSON.parse(rawV1);
      if (isV1State(parsedV1)) {
        const migrated = migrateV1ToV2(parsedV1);
        storage.setItem(STORAGE_KEY_V2, JSON.stringify(migrated));
        return { state: migrated, migratedFromV1: true };
      }
    }
  } catch {
    // Fall back to fresh v2 seed state if stored JSON is corrupted
  }

  return { state: createSeedState(), migratedFromV1: false };
}

export class MockRepository implements SalesEngineRepository {
  readonly mode: ApplicationMode;
  readonly source = 'mock' as const;
  private storage: StorageLike | null;
  private snapshot: SalesEngineState;
  public migratedFromV1: boolean;

  constructor(options?: { storage?: StorageLike | null; mode?: ApplicationMode }) {
    this.mode = options?.mode ?? 'demo';
    this.storage = options?.storage !== undefined ? options.storage : getBrowserLocalStorage();
    const loaded = loadOrMigrateState(this.storage);
    this.snapshot = loaded.state;
    this.migratedFromV1 = loaded.migratedFromV1;
  }

  loadState(): SalesEngineState {
    return this.snapshot;
  }

  saveState(state: SalesEngineState): void {
    this.snapshot = state;
    try {
      this.storage?.setItem(STORAGE_KEY_V2, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }

  resetState(): SalesEngineState {
    const fresh = createSeedState();
    this.saveState(fresh);
    return fresh;
  }

  products: SalesEngineRepository['products'] = {
    list: async () => this.snapshot.products,
    getById: async (id) => this.snapshot.products.find((p) => p.id === id) ?? null,
    save: async (product) => {
      const exists = this.snapshot.products.some((p) => p.id === product.id);
      const products = exists
        ? this.snapshot.products.map((p) => (p.id === product.id ? product : p))
        : [product, ...this.snapshot.products];
      this.saveState({ ...this.snapshot, products });
      return product;
    },
    remove: async (id) => {
      this.saveState({
        ...this.snapshot,
        products: this.snapshot.products.filter((p) => p.id !== id),
      });
    },
  };

  campaigns: SalesEngineRepository['campaigns'] = {
    list: async () => this.snapshot.campaigns,
    getById: async (id) => this.snapshot.campaigns.find((c) => c.id === id) ?? null,
    create: async (campaign, initialTrackingNumbers = []) => {
      this.saveState({
        ...this.snapshot,
        campaigns: [campaign, ...this.snapshot.campaigns],
        trackingNumbers: [...initialTrackingNumbers, ...this.snapshot.trackingNumbers],
      });
      return campaign;
    },
    update: async (campaign) => {
      this.saveState({
        ...this.snapshot,
        campaigns: this.snapshot.campaigns.map((c) => (c.id === campaign.id ? campaign : c)),
      });
      return campaign;
    },
    updateStatus: async (id, status) => {
      const target = this.snapshot.campaigns.find((c) => c.id === id);
      if (!target) return null;
      const updated = { ...target, status, updatedAt: new Date().toISOString() };
      this.saveState({
        ...this.snapshot,
        campaigns: this.snapshot.campaigns.map((c) => (c.id === id ? updated : c)),
      });
      return updated;
    },
    listTrackingNumbers: async (campaignId) =>
      campaignId
        ? this.snapshot.trackingNumbers.filter((tn) => tn.campaignIds.includes(campaignId))
        : this.snapshot.trackingNumbers,
    enroll: async (enrollment) => {
      this.saveState({
        ...this.snapshot,
        enrollments: [enrollment, ...this.snapshot.enrollments],
      });
      return enrollment;
    },
    updateEnrollmentStage: async (id, stage) => {
      this.saveState({
        ...this.snapshot,
        enrollments: this.snapshot.enrollments.map((e) =>
          e.id === id ? { ...e, funnelStage: stage, lastTouchAt: new Date().toISOString() } : e
        ),
      });
    },
  };

  prospects: SalesEngineRepository['prospects'] = {
    listCompanies: async () => this.snapshot.companies,
    listContacts: async (options) => {
      return this.snapshot.contacts.filter((ct) => {
        if (options?.onlyIndividuals) return ct.companyId === null;
        if (options?.companyId !== undefined) return ct.companyId === options.companyId;
        return true;
      });
    },
    saveCompany: async (company) => {
      const exists = this.snapshot.companies.some((c) => c.id === company.id);
      const companies = exists
        ? this.snapshot.companies.map((c) => (c.id === company.id ? company : c))
        : [company, ...this.snapshot.companies];
      this.saveState({ ...this.snapshot, companies });
      return company;
    },
    saveContact: async (contact) => {
      const exists = this.snapshot.contacts.some((c) => c.id === contact.id);
      const contacts = exists
        ? this.snapshot.contacts.map((c) => (c.id === contact.id ? contact : c))
        : [contact, ...this.snapshot.contacts];
      this.saveState({ ...this.snapshot, contacts });
      return contact;
    },
    saveProductMatch: async (match) => {
      this.saveState({
        ...this.snapshot,
        productMatches: [
          match,
          ...this.snapshot.productMatches.filter(
            (m) =>
              !(
                m.productId === match.productId &&
                m.targetType === match.targetType &&
                m.companyId === match.companyId &&
                m.contactId === match.contactId
              )
          ),
        ],
      });
      return match;
    },
    toggleDoNotContact: async (contactId) => {
      const target = this.snapshot.contacts.find((c) => c.id === contactId);
      if (!target) return null;
      const updated = { ...target, doNotContact: !target.doNotContact };
      this.saveState({
        ...this.snapshot,
        contacts: this.snapshot.contacts.map((c) => (c.id === contactId ? updated : c)),
      });
      return updated;
    },
  };

  workflows: SalesEngineRepository['workflows'] = {
    listDefinitions: async () => this.snapshot.workflowDefinitions,
    listVersions: async (workflowId) =>
      this.snapshot.workflowVersions.filter((v) => v.workflowId === workflowId),
    saveDraft: async (workflowId, nodes, edges, changeSummary) => {
      const result = saveWorkflowDraft(
        this.snapshot.workflowDefinitions,
        this.snapshot.workflowVersions,
        workflowId,
        nodes,
        edges,
        { changeSummary }
      );
      this.saveState({
        ...this.snapshot,
        workflowDefinitions: result.definitions,
        workflowVersions: result.versions,
      });
      return {
        definition: result.definitions.find((d) => d.id === workflowId)!,
        version: result.savedVersion,
      };
    },
    publishVersion: async (workflowId, versionId, changeSummary) => {
      const result = publishWorkflowVersion(
        this.snapshot.workflowDefinitions,
        this.snapshot.workflowVersions,
        workflowId,
        versionId,
        { changeSummary }
      );
      this.saveState({
        ...this.snapshot,
        workflowDefinitions: result.definitions,
        workflowVersions: result.versions,
      });
      return {
        definition: result.definitions.find((d) => d.id === workflowId)!,
        version: result.publishedVersion,
      };
    },
    recordExecution: async (execution) => {
      this.saveState({
        ...this.snapshot,
        executions: [
          execution,
          ...this.snapshot.executions.filter((e) => e.id !== execution.id).slice(0, 19),
        ],
      });
      return execution;
    },
  };

  calls: SalesEngineRepository['calls'] = {
    list: async () => this.snapshot.calls,
    listConversations: async () => this.snapshot.conversations,
    recordCall: async (call) => {
      this.saveState({ ...this.snapshot, calls: [call, ...this.snapshot.calls] });
      return call;
    },
    updateCall: async (call) => {
      this.saveState({
        ...this.snapshot,
        calls: this.snapshot.calls.map((c) => (c.id === call.id ? call : c)),
      });
      return call;
    },
  };

  sales: SalesEngineRepository['sales'] = {
    listOpportunities: async () => this.snapshot.opportunities,
    createOpportunity: async (opportunity) => {
      this.saveState({
        ...this.snapshot,
        opportunities: [opportunity, ...this.snapshot.opportunities],
      });
      return opportunity;
    },
    moveOpportunityStage: async (oppId, stage, lossReason) => {
      const target = this.snapshot.opportunities.find((o) => o.id === oppId);
      if (!target) return null;
      const updated = {
        ...target,
        stage,
        lossReason: stage === 'lost' ? lossReason : target.lossReason,
        updatedAt: new Date().toISOString(),
      };
      this.saveState({
        ...this.snapshot,
        opportunities: this.snapshot.opportunities.map((o) => (o.id === oppId ? updated : o)),
      });
      return updated;
    },
    listTasks: async () => this.snapshot.tasks,
    saveTask: async (task) => {
      const exists = this.snapshot.tasks.some((t) => t.id === task.id);
      const tasks = exists
        ? this.snapshot.tasks.map((t) => (t.id === task.id ? task : t))
        : [task, ...this.snapshot.tasks];
      this.saveState({ ...this.snapshot, tasks });
      return task;
    },
    deleteTask: async (taskId) => {
      this.saveState({
        ...this.snapshot,
        tasks: this.snapshot.tasks.filter((t) => t.id !== taskId),
      });
    },
  };
}
