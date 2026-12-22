import type { ApplicationMode } from '../domain/models';
import { MockRepository, type StorageLike } from './mockRepository';
import { ApiRepository } from './apiRepository';
import type { SalesEngineRepository } from './types';

export * from './types';
export { MockRepository, loadOrMigrateState } from './mockRepository';
export { ApiRepository, ApiNotImplementedError } from './apiRepository';

export function createSalesEngineRepository(options?: {
  mode?: ApplicationMode;
  backend?: 'mock' | 'api';
  storage?: StorageLike | null;
}): SalesEngineRepository {
  const mode = options?.mode ?? 'demo';
  const backend = options?.backend ?? 'mock';

  if (backend === 'api') {
    return new ApiRepository();
  }
  return new MockRepository({ mode, storage: options?.storage });
}
