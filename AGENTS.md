# AGENTS.md — Sales Engine

## Overview
Sales Engine is an interactive Persian/RTL dark-mode B2B/B2C Sales Intelligence & Campaign Management SaaS frontend prepared for integration with a future Python/FastAPI backend. It connects workspaces/business units, products, campaigns, tracking numbers, deduplicated companies and unified B2B/B2C contacts, product matching, a versioned visual workflow builder (`@xyflow/react`), structured AI agent contracts, multi-channel inbox, VoIP inbound call tracking, sales pipeline Kanban, and multi-currency analytics.

## Architecture
- `src/domain/models.ts`: Canonical schema v2 TypeScript interfaces (`Workspace`, `BusinessUnit`, `Money`, unified `Contact`, `TrackingNumber`, `WorkflowDefinition`/`WorkflowVersion`, structured `WorkflowConditionGroup`, `JsonSchemaObject`, provider-ready `Message`/`CallRecord`).
- `src/domain/money.ts`: ISO 4217 `Money` helpers (`addMoneySameCurrency`, `sumMoneyByCurrency`, `divideMoney`) with zero silent currency conversion.
- `src/domain/validation.ts`: Strict relationship validators (`validateContact`, `validateTargetRelation`, `validateProductMatch`, `validateCampaignEnrollment`, `validateWorkflowExecution`, `validateConversation`, `validateOpportunity`, `validateWorkflowConditionGroup`, `validateJsonSchemaObject`).
- `src/domain/variables.ts`: Structured variable registry and template validation (`{{company.name}}`, `{{campaign.did}}`, etc.).
- `src/domain/logic.ts`: Pure business logic decoupled from React (normalization, company/contact deduplication, weighted qualification scoring, multi-currency KPI/revenue aggregations, `TrackingNumber`-based DID call attribution, immutable workflow draft/publish versioning, safe structured condition evaluation without `eval`).
- `src/domain/migration.ts`: Deterministic `localStorage` schema v1 -> v2 migration (`sales_engine_state_v1` -> `sales_engine_state_v2`).
- `src/domain/formatters.ts`: Persian/LTR formatting (`formatMoney`, `formatMoneyByCurrency`, `formatConditionGroupSummary`, `formatJsonSchema`) and status labels.
- `src/api/clientConfig.ts`: Centralized API base URL, timeout, headers, and `ApplicationMode` configuration.
- `src/repositories/`: Frontend repository boundary (`SalesEngineRepository`, `MockRepository`, non-fetching `ApiRepository` scaffold, factory in `index.ts`).
- `src/services/demoOperations.ts`: Isolated simulated demo operations guarded by `assertDemoMode`.
- `src/state/localPreferences.ts`: Browser-only UI preferences (`sales_engine_nav_v1`, `sales_engine_prefs_v1`) separated from business records.
- `src/state/store.tsx`: Shared `SalesEngineProvider` context delegating persistence to `SalesEngineRepository` and surfacing `appMode` / `repositorySource`.
- `src/mock/seedData.ts`: Interconnected schema v2 seed data (`Jeyhani Art` workspace with 3 business units: `Jeyhani Art`, `Software Business Unit`, `Gold Products Business Unit`).
- `src/components/ui/Primitives.tsx`: Reusable dark SaaS component kit.
- `src/components/layout/AppShell.tsx`: Persistent RTL layout with collapsible right sidebar (6 groups, 14 routes), topbar global search (including B2C contacts), and global `LiveCallOverlay`.

## Design System & RTL Rules
- Primary direction: `dir="rtl"`, `lang="fa"`. Sidebar sits on the right.
- Technical identifiers (domains, emails, phones, DIDs, JSON schemas, variable tokens, ISO 4217 currency codes) use `.ltr` (`direction: ltr; unicode-bidi: isolate`).
- Fonts: `Vazirmatn` (UI/Persian) + `JetBrains Mono` (tabular metrics, codes, phone numbers).
- Colors: `#0B0F14` canvas, `#0E131A` sidebar, `#121821` surface, `#1F2A38` hairline borders, `#3B82F6` primary accent, `#10B981` success, `#F59E0B` warning, `#EF4444` error.
- Anti-slop discipline: Zero static pill enclosures for metadata, single-elevation flat cards with 1px hairline borders, no thick colored side accent stripes, tabular numerals on all KPIs/tables.

## Business Logic Boundaries
- Marketing Funnel (`CampaignEnrollment.funnelStage`) and Sales Pipeline (`Opportunity.stage`) are strictly separate and connected via Sales Handoff or inbound call conversion.
- B2B and B2C persons share the canonical `Contact` entity (`companyId !== null` for B2B, `companyId === null` for standalone B2C). Missing relationship IDs use `null`, never `''`.
- All monetary values use `Money { amount, currency }` (ISO 4217). Mixed-currency totals never silently convert; `singleCurrencyTotal` is `null` when multiple currencies exist.
- Published `WorkflowVersion` snapshots are immutable. Saving edits updates/creates a draft version; `WorkflowExecution` pins exact `workflowDefinitionId` and `workflowVersionId`.
- Workflow conditions are structured `WorkflowConditionGroup` trees — `eval` and arbitrary code execution are forbidden.
- Zero-denominator KPIs return `null` and display `N/A`.
- Unmatched call DIDs are stored with `attributionStatus: 'unknown'` and never guessed.
- Simulated operations (`runDiscoverySimulation`, `simulateIncomingCall`, `simulateInboundReply`, `triggerAgentDemoRun`) throw `DemoOperationBlockedError` when `appMode !== 'demo'`.

## Quality Assurance
1. Run unit tests: `npm test` (`tsx --test src/domain/logic.test.ts src/domain/backendReadiness.test.ts`)
2. Run typecheck & build: `npm run lint` and `npm run build`
3. Verify visually and interactively in headless Chromium (`playwright-cli`) at 1440x900 desktop.
