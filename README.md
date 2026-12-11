# OpslyDesk — Enterprise IT Service Management (ITSM) Platform

OpslyDesk is a full-stack, multi-tenant Enterprise IT Service Management (ITSM) platform built for internal corporate IT departments and managed service desks. It unifies incident management, service catalog requests, automated UTC SLA enforcement, IT asset & QR lifecycle tracking, CMDB dependency mapping, problem & CAB change governance, an approved-knowledge-base Gemini AI Support Assistant, bilingual English/Arabic RTL support, and installable PWA capabilities.

---

## Key Capabilities

- **Executive Operations Dashboard**: Real-time metrics across open/pending/critical tickets, SLA compliance and breaches, average resolution time, priority/category/department breakdowns, 7-day volume charts, agent workload, and live audit/activity streams.
- **ITIL Incident & Ticket Management (`/app/tickets`, `/app/incidents`)**: Unique sequential ticket numbers (`OPS-###`), Impact × Urgency auto-calculated P1–P4 priority matrix, 7-stage lifecycle (`New`, `Assigned`, `In Progress`, `Pending`, `Resolved`, `Closed`, `Cancelled`), duplicate detection, ticket merging, watchers, escalation, policy-governed reopening, internal notes vs. public replies, file attachments, and CSAT ratings.
- **Service Catalog & Multi-Stage Approvals (`/app/catalog`, `/app/approvals`)**: Configurable catalog items (hardware, software, VPN, onboarding/offboarding, permissions) with audience rules, dynamic forms, multi-stage approvals, and fulfillment task checklists.
- **Automated UTC SLA Engine (`/app/sla`)**: Priority-based response and resolution targets (default P1 `15m/4h`, P2 `30m/8h`, P3 `4h/2d`, P4 `8h/5d`), timezone-aware business-hours calendars, regional holiday exclusions, Pending pause/resume credit, warning thresholds, automatic breach escalation, and scheduled server-side evaluation.
- **AI Support Assistant (`/app/ai-assistant`)**: Server-side Google Gemini (`@google/genai`) Retrieval-Augmented Generation restricted strictly to approved, non-expired internal Knowledge Base articles and user-authorized ticket lookups, with explicit user confirmation required before creating tickets or escalating to human agents.
- **IT Asset Management & CMDB (`/app/assets-cmdb`, `/app/cmdb`)**: 9 asset categories, 6 lifecycle states (`Requested` → `Purchased` → `In Stock` → `Assigned` → `Maintenance` → `Retired`), QR code label generation & camera/file QR scanning (`qrcode`, `jsqr`), duplicate serial validation, custody transfer/return, maintenance logs, warranty/overdue return alerts, and CI dependency impact analysis.
- **Problem & Change Management (`/app/problems`, `/app/changes`)**: Root cause analysis, known errors, workarounds, corrective action tracking, Standard/Normal/Emergency change workflows, risk & impact analysis, implementation/rollback plan locking, CAB approvals, maintenance calendar, and Post-Implementation Reviews (PIR).
- **11-Role Enterprise RBAC & Security (`/app/governance`)**: Server-enforced and Firestore-rule-enforced role and resource-level access control across 11 enterprise roles and 23 workspace modules, plus immutable audit logs.
- **Bilingual English / Arabic RTL & Installable PWA**: Instant `EN` / `العربية` toggle with full RTL layout mirroring (`dir="rtl"`) and offline-capable Service Worker caching via `vite-plugin-pwa`.

---

## Technology Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide Icons, Motion |
| Backend Runtime | Node.js, Express (`server.ts`), WebSockets (`ws`) |
| Database & Auth | Firebase Authentication, Cloud Firestore, Firebase Storage, Firebase Admin SDK + server-side tenant store |
| AI / RAG | Google Gemini API (`@google/genai`, server-side only) |
| Assets & QR | `qrcode`, `jsqr`, browser Camera API |
| PWA | `vite-plugin-pwa` (Workbox precaching & Google Fonts runtime caching) |
| Billing | Stripe Checkout & Billing Portal (live or sandbox fallback) |

---

## Repository Structure

```text
.
├── worker.ts                         # Cloudflare Worker edge entrypoint (SPA assets, API/WS proxy, SLA Cron)
├── wrangler.jsonc                    # Cloudflare Workers config (Static Assets, observability, 5-min Cron)
├── tsconfig.worker.json              # Isolated WebWorker TypeScript check config
├── server.ts                         # Express REST API, OAuth 2.0, WebSocket server, Vite middleware
├── server/
│   ├── geminiRag.ts                  # Approved-KB selector & structured Gemini RAG assistant
│   ├── kbSelector.ts                 # Shared pure-TS approved KB selector for Node & Cloudflare Workers
│   ├── seedData.ts                   # Multi-tenant initial workspace seed & subscription plans
│   └── slaEngine.ts                  # UTC business-calendar SLA evaluation, pause/resume & escalation
├── src/
│   ├── App.tsx                       # Application shell, fixed sidebar, global search & modals
│   ├── index.css                     # Tailwind CSS v4 tokens, architectural surfaces & RTL support
│   ├── pages/
│   │   ├── public/                   # Page-based marketing & public documentation routes (/capabilities, /solutions, /pricing, /security, /docs)
│   │   ├── auth/                     # Authentication route pages (/auth/login, /auth/register, /auth/invite, /auth/claim)
│   │   └── app/                      # Dedicated workspace route pages & AppPageRouter (/app/*)
│   ├── components/                   # Reusable feature views, shell widgets, modals & QR scanner
│   ├── i18n/                         # English & Arabic translation dictionaries + RTL I18nContext
│   ├── lib/
│   │   ├── firebase.ts               # Client Firebase App, Auth, Firestore, Storage initialization
│   │   ├── firebaseAdmin.ts          # Server-side Firebase Admin SDK initialization
│   │   ├── firestoreService.ts       # Client Firestore mirroring & Firebase Storage upload helpers
│   │   ├── rbac.ts                   # 11-role permission matrix, resource checks, ITIL priority matrix
│   │   ├── router.ts                 # Clean URL parser & builder (/docs, /auth/*, /app/*)
│   │   ├── slaCalendar.ts            # Timezone-aware working-hours & holiday calendar arithmetic
│   │   └── csvExport.ts              # Operational CSV report exporter
│   └── types/opsly.ts                # Core TypeScript domain interfaces
├── docs/
│   ├── ARCHITECTURE_AND_DATA.md      # System design, Firestore blueprint, Security Rules & SLA math
│   ├── API_REFERENCE.md              # Full REST & WebSocket endpoint specification
│   ├── USER_AND_ADMIN_GUIDE.md       # Role matrix, module workflows, PWA, i18n & ops guide
│   └── CLOUDFLARE_WORKER.md          # Cloudflare Workers edge deployment, secrets & Cron guide
├── tests/
│   ├── itsm.test.ts                  # Unit tests for ITIL matrix, SLA calendar, RBAC & Gemini RAG
│   └── worker.test.ts                # Unit tests for Cloudflare Worker routing, headers & standalone endpoints
├── firestore.rules                   # Hardened Firestore security rules (Default-Deny + Tenant Gate)
├── firestore.rules.test.ts           # Firestore security rules test harness
├── firebase-blueprint.json           # Canonical Firestore entity & collection schemas
├── security_spec.md                  # Security invariants & adversarial payload test matrix
└── vite.config.ts                    # Vite + Tailwind + VitePWA configuration
```

---

## Environment Variables

Configure environment variables via `.env` (refer to `.env.example` — never commit secrets):

| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Yes (for AI) | Server-side Google Gemini API key used in `server/geminiRag.ts` |
| `APP_URL` | Recommended | Public base URL for OAuth callback generation & redirects |
| `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` | Optional | GitHub OAuth 2.0 app credentials for SSO sign-in |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional | Google Cloud OAuth 2.0 credentials for SSO sign-in |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Optional | Live Stripe Checkout & Portal integration (uses sandbox mode if unset) |
| `PORT` | Runtime (`3000`) | HTTP + WebSocket server port (defaults to `3000`) |

---

## Development, Testing & Production Commands

```bash
# Install dependencies
npm install

# Run full-stack development server (Express + Vite middlewares + WebSocket on port 3000)
npm run dev

# Type-check TypeScript codebase
npm run lint

# Run automated ITSM core engine unit tests (ITIL matrix, SLA calendar, RBAC, Gemini RAG)
npx tsx --test tests/itsm.test.ts

# Build production frontend bundle + PWA service worker
npm run build

# Start production server
npm start
```

---

## Detailed Documentation

- **[Architecture, Data Schema & Security Rules](docs/ARCHITECTURE_AND_DATA.md)**
- **[Complete REST & WebSocket API Reference](docs/API_REFERENCE.md)**
- **[User, Role & Administrator Operations Guide](docs/USER_AND_ADMIN_GUIDE.md)**
- **[Cloudflare Workers Deployment Guide](docs/CLOUDFLARE_WORKER.md)**
- **In-App Interactive Documentation**: Available live inside the web app at `/docs` (public) and `/app/docs` (authenticated workspace).
