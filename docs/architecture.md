# Architecture Overview

Sales Engine keeps domain logic, persistence boundaries, demo simulations, and React UI cleanly separated so the frontend can swap `MockRepository` for `ApiRepository` once the Python/FastAPI backend is implemented.

## Layer Map
```text
src/
  api/
    clientConfig.ts         # Centralized API base URL, timeout, headers, ApplicationMode
  domain/
    models.ts               # Canonical schema v2 TypeScript interfaces
    money.ts                # ISO 4217 Money arithmetic (zero silent conversion)
    validation.ts           # Strict relationship, condition, and JSON Schema validators
    variables.ts            # Registered template variables and validation
    logic.ts                # Pure domain calculations, dedupe, attribution, immutable workflow versioning
    migration.ts            # Deterministic localStorage v1 -> v2 migration
    formatters.ts           # Persian/LTR formatters (Money, conditions, schemas, labels)
    logic.test.ts           # Core domain logic tests (node:test)
    backendReadiness.test.ts # Backend-readiness & migration tests (node:test)
  repositories/
    types.ts                # SalesEngineRepository + 6 domain repository interfaces
    mockRepository.ts       # localStorage-backed mock implementation with v1->v2 auto-migration
    apiRepository.ts        # Typed FastAPI scaffold (no live fetches, no mock fallback)
    index.ts                # Repository factory based on ApplicationMode / env
  services/
    demoOperations.ts       # Pure builders for simulated calls/replies/discovery/agent runs (guarded)
  state/
    localPreferences.ts     # UI-only browser preferences (nav state, demo banner visibility)
    store.tsx               # React context wiring repository, domain logic, and UI actions
  mock/
    seedData.ts             # Schema v2 demo seed data
  components/               # Feature views preserving RTL dark-mode design system
```

## Persistence Separation
- **Business data (demo mode)**: `sales_engine_state_v2` via `MockRepository` (migrates automatically from `sales_engine_state_v1` if present).
- **UI-only local preferences**: `sales_engine_nav_v1` (last visited route) and `sales_engine_prefs_v1` (demo banner visibility).

## Application Modes
- `demo` (default): Uses `MockRepository`; simulated operations (`simulateIncomingCall`, `runDiscoverySimulation`, `triggerAgentDemoRun`, `simulateInboundReply`) are enabled.
- `production`: Uses `ApiRepository` scaffold (or refuses mock fallbacks); all simulated operations throw `DemoOperationBlockedError` and simulation buttons are disabled/hidden in the UI.
