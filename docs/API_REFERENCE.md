# OpslyDesk — REST & WebSocket API Reference

All workspace endpoints are served by Express (`server.ts`) and require an authenticated Bearer session token (`Authorization: Bearer <token>`) unless marked **Public**. Multi-tenant scoping uses the active session organization or the `X-Opsly-Org` request header.

---

## 1. WebSocket Real-Time Stream

- **Endpoint**: `ws(s)://<host>/ws?token=<bearer_token>`
- **Authentication**: Token validated on upgrade; unauthorized connections close with code `4401`.
- **Events**:
  - `{"type": "ws:connected"}` — Connection established.
  - `{"type": "workspace:updated", "module": "<module>", "orgId": "<orgId>"}` — Broadcast to all authenticated members of `orgId` whenever tickets, chats, inquiries, assets, changes, approvals, or governance records update.

---

## 2. Authentication, OAuth 2.0 & Onboarding

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/public/plans` | Public | Returns Starter, Growth, and Enterprise subscription tier definitions |
| `GET` | `/api/auth/status` | Optional Bearer | Returns session status, user memberships, demo claim state, and OAuth provider availability |
| `POST` | `/api/auth/register` | Public | Creates user account + fresh isolated organization workspace |
| `POST` | `/api/auth/login` | Public | Verifies scrypt credentials and issues a 7-day Bearer session token |
| `POST` | `/api/auth/firebase` | Public (Firebase ID Token) | Verifies Firebase ID token via `firebase-admin` and syncs/issues workspace session |
| `POST` | `/api/auth/claim-demo` | Public | First-run bootstrap to claim Admin ownership of the seeded workspace |
| `POST` | `/api/auth/oauth/:provider/url` | Public | Generates GitHub or Google OAuth 2.0 authorization URL with CSRF state |
| `GET` | `/auth/callback/:provider` | Public (OAuth Callback) | Exchanges provider code, verifies verified email, and posts short-lived exchange code to opener |
| `POST` | `/api/auth/oauth/exchange` | Public | Exchanges one-time OAuth code for Bearer session token & workspace payload |
| `POST` | `/api/auth/logout` | Bearer | Invalidates active session token |
| `GET` | `/api/invitations/:token` | Public | Previews organization, role, team, and acceptance state for an invite link |
| `POST` | `/api/invitations/:token/accept` | Public | Registers/authenticates user and joins invited organization workspace |

---

## 3. Workspace, Teams & Organization Admin

| Method | Path | Permission Required | Description |
| --- | --- | --- | --- |
| `GET` | `/api/workspace` | Authenticated Member | Returns role-scoped `WorkspacePayload` (auto-refreshes stored SLA flags) |
| `POST` | `/api/organizations/signup` | Bearer | Provisions a new additional organization workspace for the signed-in user |
| `POST` | `/api/teams` | `team:create` | Adds a new support team queue |
| `POST` | `/api/categories` | `team:create` | Adds a new ticket/catalog classification category |
| `POST` | `/api/invitations` | `team:approve` | Generates single-use invitation link with role (`roleId`) and team assignment |
| `PATCH` | `/api/profile` | Authenticated Member | Updates current user's display name, job title, department, location, and phone |
| `PATCH` | `/api/admin/org` | `admin:edit` | Updates organization name, timezone, and default language (`en` / `ar`) |
| `PATCH` | `/api/admin/agents/:id/role` | `admin:approve` | Assigns any of the 11 enterprise roles and updates seat allocation |
| `POST` | `/api/admin/departments` | `admin:create` | Creates corporate department record with cost center and manager |
| `POST` | `/api/admin/locations` | `admin:create` | Creates physical office/site location with timezone |
| `POST` | `/api/admin/support-groups` | `admin:create` | Creates support group with lead and member IDs |
| `POST` | `/api/admin/vendors` | `admin:create` | Creates IT hardware/software vendor with contract renewal tracking |

---

## 4. Incident & Ticket Operations

| Method | Path | Permission / Gate | Description |
| --- | --- | --- | --- |
| `GET` | `/api/tickets/duplicates` | `tickets:view` | Finds potential duplicate tickets using keyword similarity on subject/description |
| `POST` | `/api/tickets` | `tickets:create` + plan allowance | Creates ticket (`OPS-###`), runs automation rules, calculates ITIL priority & UTC SLA deadlines |
| `POST` | `/api/tickets/bulk` | `tickets:edit` | Bulk status, priority, or assignee updates across selected tickets |
| `PATCH` | `/api/tickets/:id` | `tickets:edit` + resource check | Updates status/lifecycle, impact, urgency, assignee, team, or asset; handles SLA pause/resume & reopen checks |
| `POST` | `/api/tickets/:id/escalate` | `tickets:edit` + resource check | Escalates incident severity/level, notifies team leads, and logs history |
| `POST` | `/api/tickets/:id/reopen` | `tickets:edit` + policy check | Reopens resolved/closed incident within policy window with required reason |
| `POST` | `/api/tickets/:id/link` | `tickets:edit` + resource check | Links related incidents bidirectionally |
| `POST` | `/api/tickets/:id/watchers` | `tickets:edit` + resource check | Adds or removes watcher email addresses |
| `POST` | `/api/tickets/:id/attachments` | `tickets:edit` + resource check | Uploads base64 file attachment (`data/attachments`) with workspace ownership enforcement |
| `GET` | `/api/attachments/:attId` | Bearer + Org Ownership | Downloads ticket attachment securely |
| `POST` | `/api/tickets/:id/comments` | `tickets:view` + resource check | Adds `public` reply or `internal` technician note |
| `POST` | `/api/tickets/merge` | `tickets:edit` | Merges source ticket into target ticket and preserves comment trail |
| `POST` | `/api/tickets/:id/feedback` | Resource Owner / `tickets:edit` | Submits 1–5 CSAT satisfaction rating & optional note |

---

## 5. Live Chat & User Inquiries

| Method | Path | Permission Required | Description |
| --- | --- | --- | --- |
| `POST` | `/api/chat/threads` | `chat:create` | Starts a live support chat thread |
| `POST` | `/api/chat/threads/:id/messages` | `chat:create` | Sends message inside live chat thread and broadcasts via WebSocket |
| `POST` | `/api/chat/threads/:id/convert` | `chat:edit` | Converts chat transcript into a tracked support ticket |
| `PATCH` | `/api/chat/threads/:id` | `chat:edit` | Updates chat status (`active`/`resolved`) or assigned agent |
| `POST` | `/api/inquiries` | `inquiries:create` | Submits an inbound portal/email/Slack user inquiry |
| `POST` | `/api/inquiries/:id/reply` | `inquiries:edit` | Sends quick response to user inquiry |
| `POST` | `/api/inquiries/:id/convert` | `inquiries:edit` | Converts inquiry into a tracked ticket with SLA clock |
| `PATCH` | `/api/inquiries/:id` | `inquiries:edit` | Updates inquiry triage state (`new`, `replied`, `converted`, `archived`) |

---

## 6. Service Catalog, Approvals, Problem & Change Management

| Method | Path | Permission Required | Description |
| --- | --- | --- | --- |
| `POST` | `/api/catalog/items` | `catalog:approve` | Adds configurable service catalog item with custom form fields & approval stages |
| `POST` | `/api/catalog/requests` | `catalog:create` | Submits dynamic catalog request and initializes approval stages & fulfillment tasks |
| `POST` | `/api/catalog/requests/:id/stages/:stageId/decide` | `approvals:approve` | Approves or rejects a catalog request approval stage |
| `PATCH` | `/api/catalog/requests/:id/tasks/:taskId` | `catalog:edit` | Toggles fulfillment task completion (`provisioning` → `fulfilled`) |
| `POST` | `/api/problems` | `problems:create` | Creates Problem record linked to recurring incidents/assets |
| `PATCH` | `/api/problems/:id` | `problems:edit` | Updates status, root cause analysis, known error ID, workaround, or corrective actions |
| `POST` | `/api/changes` | `changes:create` | Submits Standard/Normal/Emergency change with risk, implementation, rollback & impact plans |
| `PATCH` | `/api/changes/:id` | `changes:edit` | Updates change fields, scheduled maintenance window, or Post-Implementation Review (respects plan lock) |
| `POST` | `/api/changes/:id/stages/:stageId/decide` | `changes:approve` or `approvals:approve` | Records CAB stage approval/rejection decision |

---

## 7. SLA Engine, Knowledge Base, Assets & CMDB

| Method | Path | Permission Required | Description |
| --- | --- | --- | --- |
| `PATCH` | `/api/sla-policies/:id` & `/api/sla/policies/:id` | `governance:edit` or `sla:edit` | Configures response/resolution minutes, warning threshold %, working hours, and escalation target |
| `POST` | `/api/sla/calendars` | `sla:edit` or `governance:edit` | Creates timezone-aware business-hours calendar |
| `POST` | `/api/sla/calendars/:id/holidays` | `sla:edit` or `governance:edit` | Adds holiday date (`YYYY-MM-DD`) to calendar |
| `DELETE` | `/api/sla/calendars/:id/holidays/:holId` | `sla:edit` or `governance:edit` | Removes holiday entry from calendar |
| `POST` | `/api/sla/evaluate` | `sla:view` | Triggers immediate server-side UTC SLA sweep & breach notifications |
| `POST` | `/api/articles` | `kb:create` | Creates Knowledge Base article (draft or pending approval) |
| `PATCH` | `/api/articles/:id` | `kb:edit` / `kb:approve` | Updates article content, increments version, sets expiration date, or approves for RAG |
| `POST` | `/api/articles/:id/helpful` | `kb:view` | Increments article helpful feedback count |
| `POST` | `/api/assets` | `assets_cmdb:create` | Registers asset (`AST-###`), enforces unique serial/tag check |
| `PATCH` | `/api/assets/:id` | `assets_cmdb:edit` | Updates asset details, warranty, vendor, or retirement status |
| `POST` | `/api/assets/:id/transfer` | `assets_cmdb:edit` | Transfers custody to employee/department/location and logs assignment history |
| `POST` | `/api/assets/:id/return` | `assets_cmdb:edit` | Returns assigned asset to `In Stock` custody |
| `POST` | `/api/assets/:id/maintenance` | `assets_cmdb:edit` | Records maintenance work, cost, and optional `Maintenance` lifecycle state |
| `POST` | `/api/assets/:id/audit` | `assets_cmdb:edit` | Logs physical/QR inventory audit timestamp and verification note |
| `POST` | `/api/cmdb/relations` | `cmdb:create` | Creates CI dependency link (`depends_on`, `hosts`, `routes_to`, `authenticates`, `reads_from`) |
| `DELETE` | `/api/cmdb/relations/:id` | `cmdb:edit` | Removes CI dependency link |

---

## 8. AI Support Assistant, Notifications, Automation, RBAC & Billing

| Method | Path | Permission Required | Description |
| --- | --- | --- | --- |
| `POST` | `/api/ai/chat` | `ai_assistant:create` | Queries Gemini RAG over approved non-expired KB + user-scoped tickets |
| `POST` | `/api/ai/confirm-ticket` | `ai_assistant:create` | Creates incident only after explicit user confirmation, passing conversation summary to assigned team |
| `POST` | `/api/ai/escalate` | `ai_assistant:create` | Escalates AI conversation to live human support agent queue |
| `POST` | `/api/ai/feedback` | `ai_assistant:view` | Records `helpful` / `not_helpful` rating on AI response |
| `POST` | `/api/notifications/:id/read` | Authenticated Member | Marks individual notification read |
| `POST` | `/api/notifications/read-all` | Authenticated Member | Marks all visible notifications read |
| `POST` | `/api/automation-rules` | `automation:create` | Creates keyword/category/kind auto-routing rule |
| `PATCH` | `/api/automation-rules/:id` | `automation:edit` | Enables/pauses or updates routing rule |
| `DELETE` | `/api/automation-rules/:id` | `automation:edit` | Deletes routing rule |
| `POST` | `/api/canned-responses` | `automation:create` | Adds reusable canned response macro |
| `DELETE` | `/api/canned-responses/:id` | `automation:edit` | Deletes canned response macro |
| `PATCH` | `/api/permissions` | `governance:approve` | Updates RBAC matrix cell (`roleId`, `pageKey`, `action`, `allowed`) |
| `PATCH` | `/api/agents/:id/seat` | `billing:edit` | Toggles active specialist seat (enforces plan seat cap) |
| `POST` | `/api/billing/checkout` | `billing:approve` | Creates Whop Checkout Configuration session or sandbox plan upgrade |
| `POST` | `/api/billing/portal` | `billing:approve` | Opens Whop Membership `manage_url` portal or returns sandbox billing summary |
| `POST` | `/api/webhooks/whop` | Standard Webhooks HMAC | Verifies `WHOP_WEBHOOK_SECRET` signature and syncs subscription status |
