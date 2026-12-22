import type { ApplicationMode } from '../domain/models';

export interface ApiClientConfig {
  mode: ApplicationMode;
  baseUrl: string;
  apiPrefix: string;
  timeoutMs: number;
  defaultHeaders: Record<string, string>;
}

const DEFAULT_API_BASE_URL = 'http://localhost:8000';
const DEFAULT_API_PREFIX = '/api/v1';

function readEnv(key: string): string | undefined {
  try {
    const metaEnv = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
    return metaEnv?.[key];
  } catch {
    return undefined;
  }
}

export function resolveApplicationMode(override?: ApplicationMode): ApplicationMode {
  if (override === 'demo' || override === 'production') {
    return override;
  }
  const envMode = readEnv('VITE_APP_MODE')?.toLowerCase();
  return envMode === 'production' ? 'production' : 'demo';
}

export function createApiClientConfig(
  overrides?: Partial<ApiClientConfig>
): ApiClientConfig {
  const envBase = readEnv('VITE_API_BASE_URL');
  const mode = resolveApplicationMode(overrides?.mode);

  return {
    mode,
    baseUrl: (overrides?.baseUrl ?? envBase ?? DEFAULT_API_BASE_URL).replace(/\/+$/, ''),
    apiPrefix: overrides?.apiPrefix ?? DEFAULT_API_PREFIX,
    timeoutMs: overrides?.timeoutMs ?? 15_000,
    defaultHeaders: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(overrides?.defaultHeaders ?? {}),
    },
  };
}

export function buildApiEndpointUrl(config: ApiClientConfig, path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${config.baseUrl}${config.apiPrefix}${normalizedPath}`;
}
