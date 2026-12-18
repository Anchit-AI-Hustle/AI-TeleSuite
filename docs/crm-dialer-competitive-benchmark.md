# AI-TeleSuite CRM and native dialer benchmark

Research snapshot: 18 December 2026. This is a capability benchmark, not a claim of vendor certification or feature parity.

## Product principles

1. **One customer record, one event history.** Leads, contacts, accounts, opportunities, subscriptions, tasks, consent, calls, recordings, transcripts, scores and follow-up drafts must resolve to the same owner-scoped customer identity.
2. **High-volume execution without leakage.** Intake, validation, deduplication, scoring, assignment, SLA timers, queues, retries and follow-up must be observable and auditable.
3. **A native control plane, honest telephony boundary.** TeleSuite owns CRM, campaigns, agent workflow, call attempts, dispositions, QA, reporting and provider adapters. A PSTN call still requires an authorized carrier/provider connection; a `tel:` handoff is not represented as a connected call.
4. **Consent is a hard gate.** Opt-out, missing consent, channel suppression, DNC, calling windows, attempt caps and cooldowns must be checked server-side immediately before every outbound attempt. Merging duplicate records must never turn a suppressed person into a callable lead.
5. **No fabricated call intelligence.** A call is scored only after a real recording/transcript is available. Telephony status and AI scoring status remain separate fields.

## Competitive capability benchmark

| Capability | Salesforce Sales Cloud | LeadSquared | Amazon Connect / Exotel | TeleSuite target |
|---|---|---|---|---|
| Customer data model | Leads, contacts, accounts, opportunities and activities | High-volume lead/contact records and sales activity | Customer records linked to contact/call flows | Owner-scoped CRM with Customer 360, accounts, opportunities, subscriptions, tasks, call and event history |
| Lead intake and quality | Multi-channel capture and prioritisation | Multi-source capture, quality scoring, duplicate blocking and merge | Campaign/contact list ingestion | CSV/XLSX/JSON, external DB sync, validation, canonical phone and product identity, duplicate review/merge |
| Distribution | Assignment and workflow automation | Routing by skill, availability, workload, location and performance; SLA reassignment | Agent queues, routing profiles and capacity | Product/cohort/agent queue, eligibility, score, cooldown and workload-aware assignment |
| Sales execution | Pipeline, activity management, forecasts and next actions | Cadences, built-in dialing, follow-ups, tasks and reporting | Progressive/predictive campaigns and agent-assisted calling | Native dialer console, preview/manual handoff, provider-connected call attempts, disposition, callback and CRM screen-pop |
| Call intelligence | Conversation insights and AI assistance | Recording, AI voice bot and call insights | Recording, status events, media streams and contact outcomes | Every eligible recording linked to a stable call ID, transcription, rubric score, coaching, QA and follow-up draft |
| Governance | Roles, permissions, audit and enterprise controls | Team permissions, operational controls and audit capabilities | Campaign capacity, retry and routing controls | Owner isolation, consent evidence, suppression, authenticated webhooks, idempotency and auditable events; team-level RBAC remains a release gate |
| Reporting | Pipeline, activity and forecast dashboards | Operational and conversion dashboards | Contact-centre and campaign metrics | Lead-to-call-to-conversion MIS, agent productivity, connect rate, score coverage, follow-up SLA and revenue attribution |

## Evidence and source references

- Salesforce Sales Cloud: https://www.salesforce.com/in/sales/cloud/ — lead management, activity management, account/opportunity management, workflow automation and sales reporting.
- Salesforce Sales Cloud guide: https://www.salesforce.com/in/sales/cloud/guide/ — structured CRM objects and AI-supported routing and next-best actions.
- LeadSquared lead management: https://www.leadsquared.com/lead-management-system/ — capture, quality scoring, distribution, sales automation, built-in dialing and reporting.
- LeadSquared sales CRM: https://www.leadsquared.com/sales/ — workload/skill-based distribution, SLA-aware reassignment and field/inside sales execution.
- Amazon Connect outbound campaign best practices: https://docs.aws.amazon.com/connect/latest/adminguide/outbound-campaign-best-practices.html — progressive and predictive pacing, agent availability, capacity and answering-machine detection.
- Exotel webhooks: https://developer.exotel.com/docs/references/webhooks/ — status callbacks, prompt acknowledgement and retry/fallback behaviour.

## Current TeleSuite implementation verified in repository

- CRM: lead CRUD, extended profession/designation/company profile, product-specific records, bulk import, external database sync, Customer 360, accounts, opportunities, subscriptions, tasks, lifecycle events, stage updates, assignment, archive, alerts and closed-loop metrics.
- Duplicate controls: create/import conflict detection by owner + canonical phone + product; canonical product aliases; duplicate review and merge restricted to the same product and verified phone. Merge re-homes calls, activities, tasks, opportunities, subscriptions, creative assets and engagement drafts. Consent is conservative: any non-consented/opted-out duplicate keeps the merged record suppressed.
- Dialer: native portal, agent roster, prioritized queue, preview/manual call initiation, Exotel Connect Two Numbers adapter, allow-listed custom REST adapter contract, authenticated call-status webhook, stable local call-attempt IDs, provider call IDs, hangup handling, recording ingestion, scoring retry, agent leaderboard and call/MIS views.
- Safety boundary: Exotel single-call API is not treated as a progressive/power/predictive campaign engine. Those modes are rejected unless a campaign-capable adapter is configured.
- Validation performed: repository unit tests, TypeScript typecheck, ESLint (zero errors; existing warnings remain) and Next.js production build.

## Remaining release gates (do not claim complete until verified)

1. Implement and test tenant/team RBAC (owner, admin, manager, agent, QA/read-only) with server-side permission checks and audit events. Current owner-scoped isolation is not a substitute for team-level RBAC.
2. Add a campaign execution UI and campaign engine with queue reservation, capacity-aware pacing, time windows, per-customer attempt limits, suppression re-checks, stop/pause controls and abandonment monitoring.
3. Implement provider-specific adapters and sandbox/production certification for providers beyond the current Exotel and generic HTTPS contract. Provider labels alone are not an integration.
4. Run real provider sandbox calls and webhook replay tests for every terminal state, delayed/missing recordings, duplicate callbacks, timeout, retry and hangup.
5. Validate production database migrations, credentials, recording access/retention, webhook secrets and deployed environment configuration.
6. Validate live production routes and end-to-end call-to-CRM-to-scoring-to-MIS flows before calling the platform production-complete.
