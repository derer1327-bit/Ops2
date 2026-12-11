# OpslyDesk — Architecture, Data Schema & Security Reference

## 1. System Architecture Overview

OpslyDesk uses a unified full-stack TypeScript architecture served from a single Node.js origin on port `3000`:

1. **Client Layer (React 19 + Vite 8 + Tailwind CSS v4 + Workbox PWA)**
   - Client-side SPA routing via `src/lib/router.ts` supporting public marketing & documentation routes (`/`, `/capabilities`, `/solutions`, `/pricing`, `/security`, `/docs`), authentication flows (`/auth/login`, `/auth/register`, `/auth/invite`, `/auth/claim`, `/auth/forgot-password`), and 24 workspace routes under `/app/*`.
   - Bilingual English (`ltr`) and Arabic (`rtl`) runtime switching via `src/i18n/I18nContext.tsx` and logical Tailwind spacing (`ms-`, `me-`, `ps-`, `pe-`, `text-start`, `text-end`).
   - Installable Progressive Web App (`vite-plugin-pwa`) with offline fallback indicator (`OfflineIndicator.tsx`) and precached static shell.

2. **Application Server Layer (`server.ts` + `server/*`)**
   - Express REST API handling authentication, multi-tenant workspace state, ITIL ticket workflows, SLA evaluation, asset QR/custody lifecycle, approvals, billing, and Gemini RAG.
   - Real-time WebSocket server (`/ws`) authenticating Bearer session tokens and broadcasting organization-scoped `workspace:updated` events to connected members.
   - Scheduled server-side SLA evaluator running on an interval and via `POST /api/sla/evaluate`, never relying on browser timers for enforcement.

3. **Persistence & Identity Layer (Firebase Auth + Cloud Firestore + Firebase Storage + Server Tenant Store)**
   - **Firebase Authentication**: Supports Google Workspace sign-in (`signInWithPopup`) and password recovery (`sendPasswordResetEmail`), bridged to backend sessions via `POST /api/auth/firebase` using `firebase-admin`.
   - **First-Party OAuth 2.0 & Scrypt Credentials**: Supports GitHub OAuth, Google OAuth 2.0 (`openid email profile` with verified-email enforcement), and salted `crypto.scryptSync` password verification with SHA-256 hashed Bearer session tokens.
   - **Cloud Firestore & Storage (`src/lib/firestoreService.ts`)**: Mirrors user profiles, workspaces, memberships, tickets, assets, and service requests to Firestore collections governed by `firestore.rules` and stores ticket attachments in Firebase Storage (`workspaces/{orgId}/tickets/{ticketId}/...`) alongside server-side attachment streaming.

---

## 2. Multi-Tenant Firestore Data Model

All tenant business records live under `/workspaces/{orgId}/...` as defined in `firebase-blueprint.json`:

| Collection Path | Entity Schema | Isolation & Access Scope |
| --- | --- | --- |
| `/users/{userId}` | `UserPublic` | Non-PII display name, department, avatar; readable by owner or bootstrapped admin |
| `/users/{userId}/private/{docId}` | `UserPrivate` | Isolated PII (`email`, `phone`, `jobTitle`, `defaultOrgId`); owner-only or admin |
| `/workspaces/{orgId}` | `Workspace` | Tenant metadata (`name`, `slug`, `planId`, `ownerUid`, `timezone`, `defaultLanguage`) |
| `/workspaces/{orgId}/members/{memberUid}` | `WorkspaceMember` | Authoritative RBAC `roleId`, `team`, `department`, `activeSeat` |
| `/workspaces/{orgId}/tickets/{ticketId}` | `TicketRecord` | Incidents, inquiries & tickets; employees scoped to `requesterUid == auth.uid` |
| `/workspaces/{orgId}/serviceRequests/{requestId}` | `ServiceRequestRecord` | Catalog requests & approval status; employees scoped to own requests |
| `/workspaces/{orgId}/assets/{assetId}` | `AssetRecord` | IT hardware/software assets & CMDB CIs; employees scoped to assigned assets |
| `/workspaces/{orgId}/problems/{problemId}` | `ProblemRecord` | Problem records, root cause analysis (`rootCause`), workarounds & known errors |
| `/workspaces/{orgId}/changes/{changeId}` | `ChangeRecord` | Standard, Normal & Emergency changes, risk, scheduled window & CAB state |
| `/workspaces/{orgId}/knowledgeArticles/{articleId}` | `KnowledgeArticleRecord` | KB articles with approval lifecycle (`draft`, `pending_approval`, `approved`, `expired`, `archived`) |
| `/workspaces/{orgId}/notifications/{notificationId}` | `NotificationRecord` | Recipient-scoped SLA warnings, ticket assignments, approvals & asset alerts |
| `/workspaces/{orgId}/aiConversations/{conversationId}` | `AiConversationRecord` | User-scoped AI Support Assistant threads |
| `/workspaces/{orgId}/aiFeedback/{feedbackId}` | `AiFeedbackRecord` | Immutable user feedback (`helpful` / `not_helpful`) linked to a conversation |
| `/workspaces/{orgId}/auditLogs/{auditId}` | `AuditLogRecord` | Append-only operational and security audit log (`update`/`delete` permanently denied) |

---

## 3. Firestore Security Rules & Invariants (`firestore.rules`)

1. **Default-Deny Safety Net**: Every unmatched document path denies all reads and writes (`allow read, write: if false;`).
2. **Master Tenant Gate**: Every workspace subcollection requires verified email (`request.auth.token.email_verified == true`) and active membership in `/workspaces/{orgId}/members/{request.auth.uid}`.
3. **Self-Privilege Escalation Prevention**: Users creating or updating their own membership cannot promote themselves to `super_admin` or `itsm_admin` unless they are the verified owner creating a brand-new workspace.
4. **Terminal-State & Immutable Field Locks**: Closed/cancelled tickets and implemented/rejected changes cannot be mutated by non-admins. `id`, `createdAt`, `requesterUid`, and `ownerUid` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
5. **Strict Schema Validation**: Every collection enforces `hasAll`, `hasOnly`, enum checks, ID regex (`^[a-zA-Z0-9_\-]+$`, max 128 chars), and explicit string length bounds to block shadow-field injection.

---

## 4. Automated UTC SLA Engine (`server/slaEngine.ts` & `src/lib/slaCalendar.ts`)

All deadlines are stored as ISO-8601 UTC timestamps and evaluated on the server:

### Default Priority Targets

| Priority | First Response Target | Resolution Target | Business Hours Only | Pause on Pending |
| --- | --- | --- | --- | --- |
| `critical` (P1) | 15 minutes | 4 hours (240m) | No (24/7) | Configurable (`false` by default) |
| `high` (P2) | 30 minutes | 8 hours (480m) | Yes | Yes |
| `medium` (P3) | 4 hours (240m) | 2 business days | Yes | Yes |
| `low` (P4) | 8 hours (480m) | 5 business days | Yes | Yes |

### Calculation & Lifecycle Rules

- **Business Calendars**: Supports configurable timezones (e.g. `UTC`, `America/New_York`, `Asia/Riyadh`), workdays (e.g. Mon–Fri or Sun–Thu), working hours (`startHour`–`endHour`), and named holiday calendars (`YYYY-MM-DD`).
- **Pause & Resume Credit**: When a ticket transitions to `waiting` (`Pending`) and `pauseOnPending` is enabled, `slaPausedAt` is recorded and an `SLAE-*` `paused` event is logged. Upon leaving `waiting`, elapsed pause minutes are added to `slaPausedMinutes` and `slaDueAt` is extended accordingly.
- **Warning & Breach Escalation**: `evaluateTicketSlaState` transitions tickets to `at_risk` when elapsed time crosses `warningThresholdPct` (default 75%) or `<= 120` remaining minutes, and to `breached` once `slaDueAt` passes—automatically generating `sla_warning` notifications and setting `escalated = true` on breach.

---

## 5. ITIL Priority Matrix (`src/lib/rbac.ts`)

`calculateItilPriority(impact, urgency)` deterministically computes priority on creation or field update:

| Impact \ Urgency | `critical` | `high` | `medium` | `low` |
| --- | --- | --- | --- | --- |
| `enterprise` | `critical` | `critical` | `high` | `medium` |
| `department` | `critical` | `high` | `medium` | `low` |
| `user` | `high` | `medium` | `medium` | `low` |

---

## 6. Gemini AI RAG Pipeline (`server/geminiRag.ts`)

1. **Approved-KB Isolation (`selectApprovedKnowledgeArticles`)**: Filters workspace articles to ONLY `status === 'approved'` and non-expired (`!expiresAt || expiresAt >= now`), scoring matches across title, category, summary, tags, and content (supporting both Latin and Arabic Unicode `\u0600-\u06ff` tokens).
2. **User-Scoped Ticket Lookup**: Passes only tickets the signed-in user is authorized to view under `canAccessTicket()`—never leaking unauthorized employee tickets.
3. **Structured Output & Safety Gate**: Calls `ai.models.generateContent` (`gemini-4-hydrogen`) with JSON schema enforcement returning `reply`, `citedArticleIds`, `suggestedCategory`, `suggestedPriority`, `suggestedImpact`, `suggestedUrgency`, `shouldOfferTicketCreation`, `draftTicketTitle`, `draftTicketSummary`, and `shouldEscalateHuman`.
4. **Confirmation-Gated Actions**: The assistant never creates a ticket or approves sensitive access autonomously; users must explicitly confirm via `POST /api/ai/confirm-ticket` or `POST /api/ai/escalate`, and every interaction is recorded in `aiLogs` and `auditLog`.
