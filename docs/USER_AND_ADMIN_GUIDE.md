# OpslyDesk — User, Role & Administrator Operations Guide

## 1. User Roles & Permission Scope (11 Enterprise Roles)

OpslyDesk enforces both module-level RBAC (`view`, `create`, `edit`, `approve`) and record-level resource scoping on the server and in Firestore Security Rules.

| Role ID | Display Name | Arabic Label | Operational Scope |
| --- | --- | --- | --- |
| `super_admin` | Super Administrator | المسؤول العام | Full platform configuration, tenant security, billing, and all 24 modules |
| `itsm_admin` | ITSM Administrator | مسؤول إدارة خدمات تقنية المعلومات | System setup, SLAs, calendars, categories, workflows, and RBAC matrix (billing view-only) |
| `it_manager` | IT Manager | مدير تقنية المعلومات | Cross-team IT operations visibility, escalations, approvals, problems, changes, and analytics |
| `service_desk_manager` | Service Desk Manager | مدير مكتب الخدمة | Queue staffing, SLA compliance, incidents, catalog approvals, automation, and reports |
| `service_desk_agent` | Service Desk Agent | وكيل مكتب الخدمة | First-line triage, incident lifecycle updates, internal/public comments, live chat, and KB edits |
| `it_technician` | IT Technician | فني تقنية المعلومات | Assigned incident remediation, asset deployment/maintenance, problems, and field audits |
| `asset_manager` | Asset Manager | مدير الأصول | Full IT asset lifecycle, QR audits, warranties, vendor contracts, and CMDB CI mapping |
| `change_manager` | Change Manager | مدير التغيير | CAB governance, risk & impact analysis, maintenance windows, and change approvals |
| `approver` | Approver | المعتمد | Authorized sign-off on service catalog requests, access grants, and CAB approval stages |
| `employee` | Employee | موظف | Self-service portal for own tickets, catalog requests, assigned assets, approved KB, and AI support |
| `auditor` | Auditor | مدقق | Read-only access across operational records, SLA history, and immutable audit trails |

---

## 2. Workspace Modules Guide

### Operations & Self-Service
- **Executive Dashboard (`/app/overview`)**: Live KPI strip (Total/Open/Pending tickets, Critical incidents, SLA Compliance %, Breaches, Average Resolution Time, Asset Inventory), UTC SLA state summary, Priority/Category/Department distributions, 7-day intake vs. resolution chart, agent workload, Next Due SLA queue, and recent activities.
- **Self-Service Portal (`/app/portal`)**: Streamlined employee portal to submit incidents, browse approved KB guides, request catalog items, track personal tickets, and view assigned hardware.
- **IT Support Assistant (`/app/ai-assistant`)**: Conversational Gemini RAG assistant grounded strictly on approved, non-expired KB articles. Suggests troubleshooting steps, looks up the user's own ticket statuses, offers confirmation-gated incident creation with summarized agent handoff, or escalates to a human agent.
- **Service Desk & Incidents (`/app/tickets`, `/app/incidents`)**: Full triage console with table/filter/search, ITIL Impact × Urgency priority calculation, duplicate detection, ticket merge, internal notes vs. public replies, attachments, watchers, escalation, reopen policy enforcement, and CSAT feedback.
- **Live Chat & User Inquiries (`/app/chat`, `/app/inquiries`)**: Real-time chat threads and multi-channel intake (`Web Portal`, `Slack Bridge`, `Email Intake`) with one-click conversion into tracked tickets.

### ITIL Processes & Governance
- **Service Catalog (`/app/catalog`)**: Prebuilt and customizable request forms (Hardware, Software Installation, Email Account, VPN Access, Network Access, Password Reset, Shared Folder Permissions, Employee Onboarding/Offboarding, Access Permissions) with audience rules, approval stages, and fulfillment checklists.
- **Approval Center (`/app/approvals`)**: Centralized queue for pending Service Catalog and Change Advisory Board (CAB) stage decisions with audit notes.
- **SLA Engine (`/app/sla`)**: Configure priority targets, warning thresholds, Pending pause/resume rules, timezone-aware business-hours calendars, and regional holiday dates, plus run on-demand SLA evaluations and inspect Running, At Risk, Breached, Paused, and Met compliance queues.
- **Problem Management (`/app/problems`)**: Track recurring incidents, Root Cause Analysis (RCA), Known Error records, workarounds, and corrective actions.
- **Change & CAB (`/app/changes`)**: Manage `standard`, `normal`, and `emergency` changes with risk levels, affected services, implementation & rollback plans (locked on approval), CAB stages, maintenance calendar, and Post-Implementation Reviews.
- **Routing & Macros (`/app/automation`)**: Keyword/category/kind auto-routing rules and reusable canned agent macros.

### Assets, Knowledge & Analytics
- **IT Asset Management (`/app/assets-cmdb`)**: Track 9 asset types across 6 lifecycle states. Generate printable QR asset tags, scan QR codes via device camera or uploaded image, detect duplicate serial numbers, transfer custody, process returns, log maintenance costs, run inventory audits, and monitor warranty expiry & overdue return alerts.
- **CMDB Explorer (`/app/cmdb`)**: Map configuration item relationships (`depends_on`, `hosts`, `routes_to`, `authenticates`, `reads_from`) and run upstream/downstream impact analysis before executing changes.
- **Knowledge Base (`/app/kb`)**: Author, version, approve, expire, and search internal runbooks. Only `approved` non-expired articles are surfaced to employees and Gemini AI RAG.
- **Notification Center (`/app/notifications`)**: Filterable multi-channel alert inbox (`in_app`, `email`, `push`) for SLA warnings, ticket assignments, approval requests, asset alerts, and change notices.
- **Reports & Analytics (`/app/reports`)**: Filter by date window and department and export CSV reports for **SLA Performance**, **Agent Workload**, **Asset Inventory**, and **Problems & Changes**.

### Administration & Security
- **Administration Hub (`/app/admin`)**: Configure organization settings (name, timezone, default language), departments, locations, support groups, vendors, and role assignments.
- **Teams & Categories (`/app/team`)**: Manage support teams, ticket categories, and single-use role-scoped member invitations.
- **Permissions & Audit (`/app/governance`)**: Interactive 11-role × 24-module RBAC matrix editor and immutable audit trail viewer.
- **Subscription & Billing (`/app/billing`)**: Manage Starter, Growth, and Enterprise seat/ticket allowances and Whop Billing Portal access.

---

## 3. Bilingual English / Arabic RTL & PWA Installation

### Language & RTL Switching
- Click the **العربية / EN** toggle in the workspace top bar at any time.
- Switching to Arabic sets `<html dir="rtl" lang="ar">`, activates Arabic translations across navigation, KPIs, lifecycle statuses, and buttons, and mirrors sidebar drawers, icons, and table alignments cleanly.

### Installing as a Progressive Web App (PWA)
- **Desktop (Chrome / Edge)**: Click the **Install App** button in the workspace header or the browser address bar install icon.
- **iOS (Safari)**: Tap **Share** → **Add to Home Screen**.
- **Android (Chrome)**: Tap the **Install** prompt or browser menu → **Install app**.
- Offline mode automatically caches the application shell and surfaces an offline banner when network connectivity drops.
