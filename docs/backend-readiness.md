# Backend Readiness Guide (Python / FastAPI)

This document summarizes the contract readiness completed on the frontend and the exact steps to connect a future Python/FastAPI backend.

## Completed Frontend Readiness
1. **Unified B2B / B2C Identity**: `IndividualProspect` merged into canonical `Contact` (`companyId: string | null`). `ProductMatch`, `CampaignEnrollment`, `WorkflowExecution`, `Conversation`, and `Opportunity` use explicit `targetType: 'company' | 'individual'` with nullable IDs (no `''` sentinels).
2. **Workspaces & Business Units**: Added `Workspace` and `BusinessUnit` (`Jeyhani Art`, `Software Business Unit`, `Gold Products Business Unit`). Products, campaigns, and tracking numbers carry `workspaceId` and `businessUnitId`.
3. **Multi-Currency Money**: Replaced free-text currency with ISO 4217 `Money { amount, currency }` across product prices, opportunity values, campaign budgets/costs, discovery estimates/caps, agent max/run costs, and analytics events. No silent conversion occurs anywhere.
4. **Immutable Workflow Versioning**: Separated `WorkflowDefinition` from immutable `WorkflowVersion`. Draft saves never mutate published snapshots. Executions pin exact `workflowDefinitionId` and `workflowVersionId`. Conditions use validated `WorkflowConditionGroup` objects (no `eval`).
5. **Structured Agent Contracts**: Agents declare typed `JsonSchemaObject` input/output schemas, `AgentToolDefinition[]`, `timeoutMs`, `maxAttempts`, `maxTokens`, `maxCost: Money`, and `permissionLevel`.
6. **Communication & Telephony Readiness**: `Message` includes provider/idempotency/received/errorCode fields. `CallRecord` includes direction, provider IDs, ring/answered/ended timestamps, hangup cause, `trackingNumberId`, `targetType`, and `isSimulated`. `TrackingNumber` supports 1..N DIDs per campaign and shared numbers.
7. **Repository Boundary**: All storage access is routed through `SalesEngineRepository` (`ProductsRepository`, `CampaignsRepository`, `ProspectsRepository`, `WorkflowsRepository`, `CallsRepository`, `SalesRepository`). `ApiRepository` declares the exact REST endpoint paths without issuing live requests.
8. **Demo vs Production Isolation**: All simulation builders sit in `src/services/demoOperations.ts` and throw `DemoOperationBlockedError` outside `demo` mode.

## Planned REST Endpoint Mapping (`ApiRepository`)
| Domain | Endpoints |
|---|---|
| Bootstrap | `GET /state/bootstrap`, `PUT /state/snapshot`, `POST /state/reset` |
| Products | `GET /products`, `GET /products/{id}`, `POST /products`, `DELETE /products/{id}` |
| Campaigns & DIDs | `GET /campaigns`, `POST /campaigns`, `PUT /campaigns/{id}`, `PATCH /campaigns/{id}/status`, `GET /tracking-numbers`, `POST /campaigns/{id}/enrollments`, `PATCH /enrollments/{id}/stage` |
| Prospects | `GET /companies`, `GET /contacts`, `POST /companies`, `POST /contacts`, `POST /product-matches`, `PATCH /contacts/{id}/dnc` |
| Workflows | `GET /workflows`, `GET /workflows/{id}/versions`, `PUT /workflows/{id}/draft`, `POST /workflows/{id}/publish`, `POST /workflows/{id}/executions` |
| Communications | `GET /calls`, `POST /calls`, `PUT /calls/{id}`, `GET /conversations` |
| Sales | `GET /opportunities`, `POST /opportunities`, `PATCH /opportunities/{id}/stage`, `GET /tasks`, `POST /tasks`, `DELETE /tasks/{id}` |

## Recommended Environment Configuration (Future Integration)
- `VITE_APP_MODE`: `'demo'` or `'production'`
- `VITE_API_BASE_URL`: e.g. `https://api.example.com/api/v1`

## Remaining Limitations (Pre-Backend)
- Authentication/RBAC, server-side workspace scoping, and multi-user concurrency are not implemented yet.
- Currency conversion (FX rates service) is intentionally absent; mixed-currency totals display per-currency breakdowns.
- VoIP webhooks, WhatsApp/Telegram/Email providers, discovery crawlers, and AI Agent runtime remain simulated in `demo` mode only.
- `ApiRepository` intentionally throws `ApiNotImplementedError` rather than issuing requests or falling back to mock data.

## Recommended First Backend Implementation Step
Stand up the FastAPI service with PostgreSQL/SQLAlchemy models matching `Workspace`, `BusinessUnit`, `Product`, `Company`, `Contact` (nullable `company_id`), and `TrackingNumber`, plus Alembic migrations and read/write endpoints for `/products` and `/contacts` so the frontend can replace `MockRepository.products` and `MockRepository.prospects` first with contract tests against the live OpenAPI schema.
