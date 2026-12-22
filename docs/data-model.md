# Data Model (Schema v2)

تمام موجودیت‌های دامنه در `src/domain/models.ts` تعریف شده‌اند و برای اتصال به بک‌اند Python/FastAPI آماده شده‌اند.

## Core Primitives
- `ApplicationMode`: `'demo' | 'production'`
- `Money`: `{ amount: number; currency: string }` (کد استاندارد ISO 4217 بدون تبدیل ضمنی ارز)
- `TargetType`: `'company' | 'individual'`
- `JsonSchemaObject` / `JsonSchemaProperty`: تعریف ساختاریافته قرارداد ورودی/خروجی Agentها و گره‌های Workflow

## Workspace & Business Units
- `Workspace`: فضای کاری اصلی (`Jeyhani Art`)
- `BusinessUnit`: واحد کسب‌وکار/برند مستقل (`Jeyhani Art`, `Software Business Unit`, `Gold Products Business Unit`)
- محصولات (`Product`)، کمپین‌ها (`Campaign`) و شماره‌های ردیابی (`TrackingNumber`) به `workspaceId` و `businessUnitId` متصل هستند.

## Products
- `Product`: دارای `unitPrice: Money` (جدا از `priceRangeLabel` نمایشی)، `workspaceId` و `businessUnitId`
- `ProductFAQ`, `ProductAsset`, `ProductObjection`

## Unified B2B / B2C Prospects
- `Company`: شرکت/مشتری حقوقی متمرکز و یکتاسازی‌شده (بر اساس دامنه، تلفن و ایمیل نرمال‌شده)
- `Contact`: مدل یکپارچه فرد برای B2B و B2C (`companyId: string | null`)؛ `companyId === null` یعنی فرد مستقل (B2C). مدل قدیمی `IndividualProspect` حذف و به `Contact` مهاجرت داده شده است.
- `ResearchEvidence`, `ChannelPermission`, `Audience`
- `ProductMatch`: دارای `targetType`, `companyId: string | null`, `contactId: string | null`

## Campaigns & Telephony Tracking
- `TrackingNumber`: موجودیت مستقل شماره DID که به `workspaceId`, `businessUnitId` و آرایه `campaignIds: string[]` متصل است (پشتیبانی از ۱ تا N شماره برای هر کمپین و شماره‌های مشترک).
- `Campaign`: دارای `workspaceId`, `businessUnitId`, `trackingNumberIds`, `discovery.costCap: Money`, `kpi.targetRevenue: Money`, `kpi.maxBudget: Money`, و `costs.*: Money`
- `CampaignEnrollment`: دارای `targetType`, `companyId: string | null`, `contactId: string | null`
- `DiscoverySourceConfig`, `QualificationWeights`

## Versioned Workflows & Structured Conditions
- `WorkflowDefinition`: شناسنامه و وضعیت کلی Workflow به همراه `draftVersionId` و `publishedVersionId`
- `WorkflowVersion`: اسنپ‌شات نسخه‌بندی‌شده (`nodes`, `edges`, `versionNumber`, `status: 'draft' | 'published' | 'archived'`, `createdAt`, `publishedAt`). نسخه‌های منتشرشده تغییرناپذیر (immutable) هستند.
- `WorkflowConditionGroup` / `WorkflowConditionRule`: ساختار اعتبارسنجی‌شده شرط‌ها (`combinator: 'all' | 'any'`, عملگرهای امن بدون `eval`)
- `WorkflowExecution`: ارجاع دقیق به `workflowDefinitionId` و `workflowVersionId` همراه با `targetType`, `companyId`, `contactId`
- `WorkflowNodeModel`, `WorkflowEdgeModel`, `NodeExecution`

## Structured Agent Contracts
- `Agent`: دارای `inputSchema: JsonSchemaObject`, `outputSchema: JsonSchemaObject`, `toolDefinitions: AgentToolDefinition[]`, `timeoutMs`, `maxAttempts`, `maxTokens`, `maxCost: Money`, `permissionLevel`
- `AgentRun`: دارای `estimatedCost: Money` و شناسه‌های nullable (`campaignId`, `companyId`, `contactId`)

## Communications & Telephony
- `Conversation`: دارای `targetType`, `companyId: string | null`, `contactId: string`
- `Message`: دارای `providerMessageId`, `providerConversationId`, `idempotencyKey`, `sentAt`, `receivedAt`, `deliveryStatus`, `errorCode`
- `CallRecord`: دارای `providerCallId`, `providerEventId`, `callDirection`, `sourceNumber`, `destinationNumber`, `dialedDid`, `trackingNumberId`, `targetType`, `ringStartedAt`, `answeredAt`, `endedAt`, `hangupCause`, `isSimulated`

## Sales & Operations
- `Opportunity`: دارای `targetType`, `companyId: string | null`, `contactId: string | null`, `value: Money`
- `TaskItem`, `ApprovalItem`, `ActivityEvent`, `Integration`, `AnalyticsEvent` (`value?: Money | null`), `AppSettings`

## Schema Migration (v1 → v2)
کلید `localStorage` برای داده‌های کسب‌وکار از `sales_engine_state_v1` به `sales_engine_state_v2` ارتقا یافته است. مهاجرت به‌صورت خودکار در `src/domain/migration.ts` بدون از دست رفتن داده‌ها و بدون تبدیل عددی ارز انجام می‌شود.
