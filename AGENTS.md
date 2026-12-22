# AGENTS.md — Sales Engine

## Overview
Sales Engine is an interactive Persian/RTL dark-mode B2B/B2C Sales Intelligence & Campaign Management SaaS prototype. It connects products, campaigns, deduplicated companies/contacts, product matching, a visual workflow builder (`@xyflow/react`), simulated AI agents, multi-channel inbox, VoIP inbound call tracking, sales pipeline Kanban, and analytics on top of a single shared persistent state (`localStorage`).

## Architecture
- `src/domain/models.ts`: Complete TypeScript interfaces for all 24 domain entities.
- `src/domain/variables.ts`: Structured variable registry and template validation (`{{company.name}}`, `{{campaign.did}}`, etc.).
- `src/domain/logic.ts`: Pure business logic decoupled from React (domain/phone/email normalization, deduplication, weighted qualification scoring, KPI/revenue aggregations returning `null` for zero denominators, DID call attribution without guessing, workflow validation).
- `src/domain/logic.test.ts`: Fast deterministic `node:test` unit test suite (`npx --yes tsx --test src/domain/logic.test.ts`).
- `src/domain/formatters.ts`: Persian/LTR formatting and status labels.
- `src/mock/seedData.ts`: Interconnected fictional demo data for Software Sales (Rasana) and Handmade Jewelry Wholesale (Jeyhani Art).
- `src/state/store.tsx`: Shared `SalesEngineProvider` context with versioned `localStorage` persistence (`sales_engine_state_v1`) and `resetDemoData()`.
- `src/components/ui/Primitives.tsx`: Reusable dark SaaS component kit.
- `src/components/layout/AppShell.tsx`: Persistent RTL layout with collapsible right sidebar (6 groups, 14 routes), topbar global search, and global `LiveCallOverlay`.

## Design System & RTL Rules
- Primary direction: `dir="rtl"`, `lang="fa"`. Sidebar sits on the right.
- Technical identifiers (domains, emails, phones, DIDs, JSON schemas, variable tokens) use `.ltr` (`direction: ltr; unicode-bidi: isolate`).
- Fonts: `Vazirmatn` (UI/Persian) + `JetBrains Mono` (tabular metrics, codes, phone numbers).
- Colors: `#0B0F14` canvas, `#0E131A` sidebar, `#121821` surface, `#1F2A38` hairline borders, `#3B82F6` primary accent, `#10B981` success, `#F59E0B` warning, `#EF4444` error.
- Anti-slop discipline: Zero static pill enclosures for metadata, single-elevation flat cards with 1px hairline borders, no thick colored side accent stripes, tabular numerals on all KPIs/tables.

## Business Logic Boundaries
- Marketing Funnel (`CampaignEnrollment.funnelStage`) and Sales Pipeline (`Opportunity.stage`) are strictly separate and connected via Sales Handoff or inbound call conversion.
- Company and Contact records are centralized and deduplicated by normalized domain, phone, and email — never duplicated per campaign.
- Zero-denominator KPIs (e.g. Cost Per Qualified Call when qualified calls = 0) return `null` and display `N/A`.
- Unmatched call DIDs are stored with `attributionStatus: 'unknown'` and never guessed.
- `doNotContact` is enforced globally in the Inbox and agent workflows.
- All external integrations (VoIP, WhatsApp, Telegram, Email, Discovery, AI Agents) are strictly simulated demo data — no real external network calls occur.

## Quality Assurance
1. Run unit tests: `npx --yes tsx --test src/domain/logic.test.ts`
2. Run build & typecheck: `compile_applet` and `lint_applet`
3. Verify visually and interactively in headless Chromium (`playwright-cli`) at 1440x900 desktop and 390x844 mobile.
