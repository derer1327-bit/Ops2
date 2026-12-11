import {
  ArrowRight,
  BookOpen,
  Bot,
  Check,
  Clock,
  Copy,
  Database,
  FileCode2,
  GitPullRequest,
  Globe,
  HardDrive,
  KeyRound,
  Layers,
  Lock,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Ticket as TicketIcon,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {ENTERPRISE_ROLES} from '../lib/rbac';
import type {PageKey} from '../types/opsly';

interface DocumentationCenterViewProps {
  embeddedInApp?: boolean;
  onNavigateModule?: (page: PageKey) => void;
  onNavigateAuth?: (mode: 'login' | 'register') => void;
}

type DocChapterId =
  | 'overview'
  | 'rbac'
  | 'servicedesk'
  | 'catalog_itil'
  | 'sla'
  | 'ai_rag'
  | 'assets_cmdb'
  | 'kb_reports'
  | 'database'
  | 'api'
  | 'deployment';

interface DocChapterMeta {
  id: DocChapterId;
  num: string;
  title: string;
  subtitle: string;
  icon: typeof BookOpen;
  keywords: string;
}

const CHAPTERS: DocChapterMeta[] = [
  {
    id: 'overview',
    num: '01',
    title: 'Architecture & Technology Stack',
    subtitle: 'Full-stack React 19, Express, WebSockets, Firebase, and PWA overview.',
    icon: Layers,
    keywords: 'architecture stack react express websocket firebase pwa rtl bilingual',
  },
  {
    id: 'rbac',
    num: '02',
    title: 'Authentication & 11-Role RBAC',
    subtitle: 'OAuth 2.0, Firebase Auth, scrypt credentials, and resource isolation.',
    icon: KeyRound,
    keywords: 'auth oauth github google firebase scrypt rbac roles permissions auditor employee admin',
  },
  {
    id: 'servicedesk',
    num: '03',
    title: 'Service Desk, Incidents & Intake',
    subtitle: '7-stage lifecycle, Impact x Urgency matrix, duplicates, merge & chat.',
    icon: TicketIcon,
    keywords: 'incidents tickets priority matrix duplicates merge escalate reopen attachments csat chat inquiries',
  },
  {
    id: 'catalog_itil',
    num: '04',
    title: 'Service Catalog, Problems & CAB Changes',
    subtitle: 'Dynamic catalog forms, multi-stage approvals, RCA, and rollback locks.',
    icon: GitPullRequest,
    keywords: 'catalog requests approvals fulfillment problem known error workaround change cab emergency',
  },
  {
    id: 'sla',
    num: '05',
    title: 'Automated UTC SLA Engine',
    subtitle: 'Timezone calendars, holiday exclusions, Pending pause credit & escalation.',
    icon: Clock,
    keywords: 'sla utc business hours calendar holiday pause resume breach warning escalation',
  },
  {
    id: 'ai_rag',
    num: '06',
    title: 'AI Support Assistant (Gemini RAG)',
    subtitle: 'Approved-KB grounding, scoped ticket lookup & confirmation-gated actions.',
    icon: Bot,
    keywords: 'gemini ai rag assistant approved knowledge base confirm ticket escalate activity log',
  },
  {
    id: 'assets_cmdb',
    num: '07',
    title: 'IT Asset Management, QR & CMDB',
    subtitle: '9 asset categories, 6 lifecycle states, camera QR scan & impact mapping.',
    icon: HardDrive,
    keywords: 'assets cmdb qr scan serial duplicate transfer return maintenance warranty audit dependency',
  },
  {
    id: 'kb_reports',
    num: '08',
    title: 'Knowledge Base, Notifications & Reports',
    subtitle: 'Article versioning & expiry, multi-channel alerts, CSV exports & admin.',
    icon: BookOpen,
    keywords: 'knowledge base versioning expiry notifications csv reports export admin billing whop',
  },
  {
    id: 'database',
    num: '09',
    title: 'Firestore Schema & Security Rules',
    subtitle: '14 collections, PII split, tenant gate & adversarial defense invariants.',
    icon: Database,
    keywords: 'firestore database schema rules pii tenant audit logs security invariants blueprint',
  },
  {
    id: 'api',
    num: '10',
    title: 'REST & WebSocket API Reference',
    subtitle: 'Complete authenticated endpoint directory across all 24 workspace modules.',
    icon: Server,
    keywords: 'api rest endpoint websocket get post patch delete bearer token routes',
  },
  {
    id: 'deployment',
    num: '11',
    title: 'Environment, Testing & Release',
    subtitle: 'Configuration variables, unit tests, production build & verification.',
    icon: Terminal,
    keywords: 'env secrets gemini whop oauth tests build deploy start lint',
  },
];

interface ApiEndpointDoc {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'WS';
  path: string;
  group: string;
  gate: string;
  summary: string;
}

const API_ENDPOINTS: ApiEndpointDoc[] = [
  {method: 'WS', path: '/ws?token=<bearer>', group: 'Realtime', gate: 'Bearer Session', summary: 'Authenticated WebSocket stream broadcasting workspace:updated events per organization.'},
  {method: 'GET', path: '/api/public/plans', group: 'Auth & Public', gate: 'Public', summary: 'Lists Starter, Growth, and Enterprise plan tiers and monthly/yearly allowances.'},
  {method: 'GET', path: '/api/auth/status', group: 'Auth & Public', gate: 'Optional Bearer', summary: 'Returns current session user, tenant memberships, demo claim state, and OAuth config flags.'},
  {method: 'POST', path: '/api/auth/register', group: 'Auth & Public', gate: 'Public', summary: 'Creates user account with salted scrypt password and provisions isolated workspace.'},
  {method: 'POST', path: '/api/auth/login', group: 'Auth & Public', gate: 'Public', summary: 'Authenticates email/password and returns 7-day Bearer session token.'},
  {method: 'POST', path: '/api/auth/firebase', group: 'Auth & Public', gate: 'Firebase ID Token', summary: 'Verifies Firebase ID token via firebase-admin and establishes workspace session.'},
  {method: 'POST', path: '/api/auth/claim-demo', group: 'Auth & Public', gate: 'Public (First Run)', summary: 'Claims initial Super Administrator ownership of the seeded workspace.'},
  {method: 'POST', path: '/api/auth/oauth/:provider/url', group: 'Auth & Public', gate: 'Public', summary: 'Generates GitHub or Google OAuth 2.0 consent URL with expiring CSRF state.'},
  {method: 'GET', path: '/auth/callback/:provider', group: 'Auth & Public', gate: 'OAuth Callback', summary: 'Validates verified provider email and delivers one-time exchange code to opener.'},
  {method: 'POST', path: '/api/auth/oauth/exchange', group: 'Auth & Public', gate: 'Public', summary: 'Trades short-lived OAuth exchange code for Bearer token and workspace payload.'},
  {method: 'POST', path: '/api/auth/logout', group: 'Auth & Public', gate: 'Bearer', summary: 'Revokes the active server-side session token.'},
  {method: 'GET', path: '/api/workspace', group: 'Workspace', gate: 'Member', summary: 'Returns role-scoped WorkspacePayload and refreshes evaluated SLA flags.'},
  {method: 'POST', path: '/api/organizations/signup', group: 'Workspace', gate: 'Bearer', summary: 'Creates a new isolated tenant workspace linked to the signed-in user.'},
  {method: 'POST', path: '/api/invitations', group: 'Team & Org', gate: 'team:approve', summary: 'Generates single-use invitation link with roleId and team assignment.'},
  {method: 'POST', path: '/api/invitations/:token/accept', group: 'Team & Org', gate: 'Public Token', summary: 'Accepts workspace invitation and provisions role-scoped agent or employee account.'},
  {method: 'GET', path: '/api/tickets/duplicates', group: 'Incidents & Tickets', gate: 'tickets:view', summary: 'Scans open tickets for keyword similarity to flag potential duplicates.'},
  {method: 'POST', path: '/api/tickets', group: 'Incidents & Tickets', gate: 'tickets:create', summary: 'Creates OPS-### record, computes Impact x Urgency priority, runs routing rules & UTC SLA.'},
  {method: 'POST', path: '/api/tickets/bulk', group: 'Incidents & Tickets', gate: 'tickets:edit', summary: 'Applies bulk status, priority, or assignee updates across selected tickets.'},
  {method: 'PATCH', path: '/api/tickets/:id', group: 'Incidents & Tickets', gate: 'tickets:edit + Scope', summary: 'Updates lifecycle status, priority, assignee, or asset; triggers SLA pause/resume.'},
  {method: 'POST', path: '/api/tickets/:id/escalate', group: 'Incidents & Tickets', gate: 'tickets:edit + Scope', summary: 'Increments escalation level, notifies team leads, and records ticket history.'},
  {method: 'POST', path: '/api/tickets/:id/reopen', group: 'Incidents & Tickets', gate: 'tickets:edit + Policy', summary: 'Reopens resolved/closed ticket within configured reopen policy window.'},
  {method: 'POST', path: '/api/tickets/:id/link', group: 'Incidents & Tickets', gate: 'tickets:edit', summary: 'Links related incidents bidirectionally.'},
  {method: 'POST', path: '/api/tickets/:id/watchers', group: 'Incidents & Tickets', gate: 'tickets:edit', summary: 'Adds or removes watcher email addresses on a ticket.'},
  {method: 'POST', path: '/api/tickets/:id/attachments', group: 'Incidents & Tickets', gate: 'tickets:edit', summary: 'Uploads attachment to tenant-owned storage with metadata persistence.'},
  {method: 'GET', path: '/api/attachments/:attId', group: 'Incidents & Tickets', gate: 'Org Ownership', summary: 'Streams stored attachment file after verifying workspace ownership.'},
  {method: 'POST', path: '/api/tickets/:id/comments', group: 'Incidents & Tickets', gate: 'tickets:view + Scope', summary: 'Appends public reply or internal technician note to ticket thread.'},
  {method: 'POST', path: '/api/tickets/merge', group: 'Incidents & Tickets', gate: 'tickets:edit', summary: 'Merges duplicate source ticket into primary target ticket.'},
  {method: 'POST', path: '/api/tickets/:id/feedback', group: 'Incidents & Tickets', gate: 'Requester / Edit', summary: 'Submits 1-5 CSAT satisfaction rating and review note.'},
  {method: 'POST', path: '/api/chat/threads', group: 'Chat & Inquiries', gate: 'chat:create', summary: 'Opens live support chat thread and broadcasts via WebSocket.'},
  {method: 'POST', path: '/api/chat/threads/:id/convert', group: 'Chat & Inquiries', gate: 'chat:edit', summary: 'Converts live chat transcript into a tracked incident/request ticket.'},
  {method: 'POST', path: '/api/inquiries/:id/convert', group: 'Chat & Inquiries', gate: 'inquiries:edit', summary: 'Converts inbound email/Slack/portal inquiry into a tracked ticket.'},
  {method: 'POST', path: '/api/catalog/items', group: 'Catalog & Approvals', gate: 'catalog:approve', summary: 'Publishes configurable catalog item with dynamic form fields and approval stages.'},
  {method: 'POST', path: '/api/catalog/requests', group: 'Catalog & Approvals', gate: 'catalog:create', summary: 'Submits catalog request and initializes approval & fulfillment task stages.'},
  {method: 'POST', path: '/api/catalog/requests/:id/stages/:stageId/decide', group: 'Catalog & Approvals', gate: 'approvals:approve', summary: 'Approves or rejects a service catalog approval gate.'},
  {method: 'PATCH', path: '/api/catalog/requests/:id/tasks/:taskId', group: 'Catalog & Approvals', gate: 'catalog:edit', summary: 'Toggles fulfillment checklist task and advances request to fulfilled.'},
  {method: 'POST', path: '/api/problems', group: 'Problems & Changes', gate: 'problems:create', summary: 'Creates Problem record with linked incidents and asset.'},
  {method: 'PATCH', path: '/api/problems/:id', group: 'Problems & Changes', gate: 'problems:edit', summary: 'Updates RCA, Known Error ID, workaround, and corrective actions.'},
  {method: 'POST', path: '/api/changes', group: 'Problems & Changes', gate: 'changes:create', summary: 'Submits Standard, Normal, or Emergency change with implementation/rollback plans.'},
  {method: 'POST', path: '/api/changes/:id/stages/:stageId/decide', group: 'Problems & Changes', gate: 'changes:approve', summary: 'Records CAB stage approval decision and locks implementation plans.'},
  {method: 'PATCH', path: '/api/sla/policies/:id', group: 'SLA Engine', gate: 'sla:edit / governance:edit', summary: 'Updates response/resolution minutes, warning threshold %, and Pending pause rules.'},
  {method: 'POST', path: '/api/sla/calendars', group: 'SLA Engine', gate: 'sla:edit', summary: 'Creates timezone-aware business-hours calendar.'},
  {method: 'POST', path: '/api/sla/calendars/:id/holidays', group: 'SLA Engine', gate: 'sla:edit', summary: 'Adds holiday date exclusion (YYYY-MM-DD) to a business calendar.'},
  {method: 'POST', path: '/api/sla/evaluate', group: 'SLA Engine', gate: 'sla:view', summary: 'Runs immediate UTC SLA sweep across active tickets and emits breach alerts.'},
  {method: 'POST', path: '/api/ai/chat', group: 'Gemini AI RAG', gate: 'ai_assistant:create', summary: 'Executes approved-KB RAG + user-scoped ticket lookup via @google/genai.'},
  {method: 'POST', path: '/api/ai/confirm-ticket', group: 'Gemini AI RAG', gate: 'ai_assistant:create', summary: 'Creates incident only upon explicit user confirmation with conversation handoff summary.'},
  {method: 'POST', path: '/api/ai/escalate', group: 'Gemini AI RAG', gate: 'ai_assistant:create', summary: 'Escalates AI chat thread to human service desk queue.'},
  {method: 'POST', path: '/api/assets', group: 'Assets & CMDB', gate: 'assets_cmdb:create', summary: 'Registers IT asset (AST-###) while rejecting duplicate serial/tag numbers.'},
  {method: 'POST', path: '/api/assets/:id/transfer', group: 'Assets & CMDB', gate: 'assets_cmdb:edit', summary: 'Transfers hardware custody to another employee/department and appends log.'},
  {method: 'POST', path: '/api/assets/:id/return', group: 'Assets & CMDB', gate: 'assets_cmdb:edit', summary: 'Returns hardware to In Stock status and clears assignee.'},
  {method: 'POST', path: '/api/assets/:id/maintenance', group: 'Assets & CMDB', gate: 'assets_cmdb:edit', summary: 'Logs maintenance service record, technician, and USD cost.'},
  {method: 'POST', path: '/api/assets/:id/audit', group: 'Assets & CMDB', gate: 'assets_cmdb:edit', summary: 'Records physical or QR scan inventory audit verification.'},
  {method: 'POST', path: '/api/cmdb/relations', group: 'Assets & CMDB', gate: 'cmdb:create', summary: 'Links configuration items (depends_on, hosts, routes_to, authenticates, reads_from).'},
  {method: 'POST', path: '/api/articles', group: 'Knowledge & Alerts', gate: 'kb:create', summary: 'Creates internal Knowledge Base article in draft or pending_approval state.'},
  {method: 'PATCH', path: '/api/articles/:id', group: 'Knowledge & Alerts', gate: 'kb:edit / kb:approve', summary: 'Edits, versions, expires, or approves KB article for employee & AI RAG access.'},
  {method: 'POST', path: '/api/notifications/read-all', group: 'Knowledge & Alerts', gate: 'Member', summary: 'Marks all visible in-app notifications as read.'},
  {method: 'POST', path: '/api/automation-rules', group: 'Automation & Admin', gate: 'automation:create', summary: 'Creates keyword/category/kind auto-routing rule.'},
  {method: 'PATCH', path: '/api/permissions', group: 'Automation & Admin', gate: 'governance:approve', summary: 'Updates 11-role x 24-module RBAC matrix cell and appends audit log.'},
  {method: 'PATCH', path: '/api/admin/agents/:id/role', group: 'Automation & Admin', gate: 'admin:approve', summary: 'Assigns enterprise role to workspace member and recalculates seat consumption.'},
  {method: 'POST', path: '/api/billing/checkout', group: 'Automation & Admin', gate: 'billing:approve', summary: 'Creates Whop Checkout Configuration session or sandbox plan upgrade.'},
  {method: 'POST', path: '/api/billing/portal', group: 'Automation & Admin', gate: 'billing:approve', summary: 'Opens Whop Membership manage_url portal or returns sandbox summary.'},
  {method: 'POST', path: '/api/webhooks/whop', group: 'Automation & Admin', gate: 'Standard Webhooks HMAC', summary: 'Verifies WHOP_WEBHOOK_SECRET signature and syncs workspace subscription state.'},
];

const FIRESTORE_COLLECTIONS = [
  {path: '/users/{userId}', entity: 'UserPublic', scope: 'Owner or Bootstrapped Admin; non-PII profile fields only.'},
  {path: '/users/{userId}/private/{docId}', entity: 'UserPrivate', scope: 'Owner-only isolated PII (email, phone, jobTitle, defaultOrgId).'},
  {path: '/workspaces/{orgId}', entity: 'Workspace', scope: 'Tenant root metadata (name, slug, planId, ownerUid, timezone, defaultLanguage).'},
  {path: '/workspaces/{orgId}/members/{memberUid}', entity: 'WorkspaceMember', scope: 'Master tenant gate + RBAC roleId assignment; blocks self-escalation.'},
  {path: '/workspaces/{orgId}/tickets/{ticketId}', entity: 'TicketRecord', scope: 'Employees limited to requesterUid == auth.uid; closed/cancelled locked.'},
  {path: '/workspaces/{orgId}/serviceRequests/{requestId}', entity: 'ServiceRequestRecord', scope: 'Catalog requests; employees scoped to own requests.'},
  {path: '/workspaces/{orgId}/assets/{assetId}', entity: 'AssetRecord', scope: 'Asset & CMDB records; employees scoped to ownerUid/assigned hardware.'},
  {path: '/workspaces/{orgId}/problems/{problemId}', entity: 'ProblemRecord', scope: 'Staff-only problem investigation, RCA, and Known Error records.'},
  {path: '/workspaces/{orgId}/changes/{changeId}', entity: 'ChangeRecord', scope: 'Staff & CAB changes; terminal implemented/rejected states locked.'},
  {path: '/workspaces/{orgId}/knowledgeArticles/{articleId}', entity: 'KnowledgeArticleRecord', scope: 'Employees see only approved articles; staff can manage drafts & expiry.'},
  {path: '/workspaces/{orgId}/notifications/{notificationId}', entity: 'NotificationRecord', scope: 'Recipient-scoped SLA warnings, assignment alerts, and approvals.'},
  {path: '/workspaces/{orgId}/aiConversations/{conversationId}', entity: 'AiConversationRecord', scope: 'User-scoped AI Support Assistant threads.'},
  {path: '/workspaces/{orgId}/aiFeedback/{feedbackId}', entity: 'AiFeedbackRecord', scope: 'Immutable AI response helpfulness ratings.'},
  {path: '/workspaces/{orgId}/auditLogs/{auditId}', entity: 'AuditLogRecord', scope: 'Append-only audit trail readable by admins & auditors; update/delete denied.'},
];

const MODULES_CATALOG: Array<{group: string; name: string; pageKey: PageKey; purpose: string}> = [
  {group: 'Operations', name: 'Executive Dashboard', pageKey: 'overview', purpose: 'Real-time KPIs, SLA compliance, breakdowns, 7-day volume chart & workload.'},
  {group: 'Operations', name: 'Self-Service Portal', pageKey: 'portal', purpose: 'Employee intake for incidents, catalog requests, approved KB & assigned assets.'},
  {group: 'Operations', name: 'IT Support Assistant', pageKey: 'ai_assistant', purpose: 'Gemini AI troubleshooting over approved KB with confirmation-gated ticket creation.'},
  {group: 'Operations', name: 'Service Desk', pageKey: 'tickets', purpose: 'Full incident/request workbench: duplicates, merge, escalate, reopen & comments.'},
  {group: 'Operations', name: 'Incidents', pageKey: 'incidents', purpose: 'Focused incident list view with impact, urgency, priority & SLA tracking.'},
  {group: 'Operations', name: 'Live Chat', pageKey: 'chat', purpose: 'Real-time WebSocket agent-employee support threads & ticket conversion.'},
  {group: 'Operations', name: 'User Inquiries', pageKey: 'inquiries', purpose: 'Multi-channel intake triage (Web Portal, Slack Bridge, Email Intake).'},
  {group: 'ITIL Processes', name: 'Service Catalog', pageKey: 'catalog', purpose: 'Dynamic request forms, audience rules, approvals & fulfillment task checklists.'},
  {group: 'ITIL Processes', name: 'Approval Center', pageKey: 'approvals', purpose: 'Centralized approval sign-off queue for catalog items and CAB changes.'},
  {group: 'ITIL Processes', name: 'SLA Engine', pageKey: 'sla', purpose: 'UTC priority targets, business calendars, holidays & live breach monitoring.'},
  {group: 'ITIL Processes', name: 'Problem Management', pageKey: 'problems', purpose: 'Recurring incident linking, RCA, Known Errors, workarounds & corrective actions.'},
  {group: 'ITIL Processes', name: 'Change & CAB', pageKey: 'changes', purpose: 'Standard/Normal/Emergency changes, risk analysis, rollback locks & PIR.'},
  {group: 'ITIL Processes', name: 'Routing & Macros', pageKey: 'automation', purpose: 'Keyword/category auto-routing rules and reusable canned agent responses.'},
  {group: 'Assets & Knowledge', name: 'Asset Management', pageKey: 'assets_cmdb', purpose: '9 asset types, 6 lifecycle states, QR tags/camera scan & warranty alerts.'},
  {group: 'Assets & Knowledge', name: 'CMDB Explorer', pageKey: 'cmdb', purpose: 'Configuration item relationship mapping and upstream/downstream impact view.'},
  {group: 'Assets & Knowledge', name: 'Knowledge Base', pageKey: 'kb', purpose: 'Article authoring, version increments, approval workflow, expiry & search.'},
  {group: 'Assets & Knowledge', name: 'Notifications', pageKey: 'notifications', purpose: 'In-app, email & push alert inbox for SLAs, assignments, approvals & assets.'},
  {group: 'Assets & Knowledge', name: 'Reports & Analytics', pageKey: 'reports', purpose: 'Date/department filters and 4 operational CSV exports.'},
  {group: 'Governance & Admin', name: 'Administration', pageKey: 'admin', purpose: 'Organization timezone/language, departments, locations, support groups & vendors.'},
  {group: 'Governance & Admin', name: 'Teams & Categories', pageKey: 'team', purpose: 'Support queues, classification categories & single-use team invitations.'},
  {group: 'Governance & Admin', name: 'Permissions & Audit', pageKey: 'governance', purpose: '11-role RBAC permission matrix editor & immutable security audit log.'},
  {group: 'Governance & Admin', name: 'Subscription & Billing', pageKey: 'billing', purpose: 'Seat allowances, monthly ticket quotas & Whop Checkout/Portal integration.'},
  {group: 'Governance & Admin', name: 'My Profile', pageKey: 'profile', purpose: 'Personal contact details, job title, location & role summary.'},
];

function CopySnippetButton({text, label = 'Copy'}: {text: string; label?: string}) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={() => {
        navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }}
      className="px-2.5 py-1 text-[11px] font-medium text-slate-600 bg-white border border-slate-200 rounded-md hover:bg-slate-50 hover:text-[#0B1120] inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
    >
      {copied ? <Check className="w-3 h-3 text-emerald-700" /> : <Copy className="w-3 h-3" />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

export function DocumentationCenterView({
  embeddedInApp = false,
  onNavigateModule,
  onNavigateAuth,
}: DocumentationCenterViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChapter, setSelectedChapter] = useState<DocChapterId | 'all'>('all');
  const [apiMethodFilter, setApiMethodFilter] = useState<'ALL' | ApiEndpointDoc['method']>('ALL');

  const q = searchQuery.trim().toLowerCase();

  const visibleChapters = useMemo(() => {
    return CHAPTERS.filter((ch) => {
      if (selectedChapter !== 'all' && ch.id !== selectedChapter) return false;
      if (!q) return true;
      return (
        ch.title.toLowerCase().includes(q) ||
        ch.subtitle.toLowerCase().includes(q) ||
        ch.keywords.toLowerCase().includes(q)
      );
    });
  }, [selectedChapter, q]);

  const filteredEndpoints = useMemo(() => {
    return API_ENDPOINTS.filter((ep) => {
      if (apiMethodFilter !== 'ALL' && ep.method !== apiMethodFilter) return false;
      if (!q) return true;
      return (
        ep.path.toLowerCase().includes(q) ||
        ep.group.toLowerCase().includes(q) ||
        ep.summary.toLowerCase().includes(q) ||
        ep.gate.toLowerCase().includes(q)
      );
    });
  }, [apiMethodFilter, q]);

  const isVisible = (id: DocChapterId) => visibleChapters.some((ch) => ch.id === id);

  return (
    <div className={embeddedInApp ? 'space-y-6' : 'max-w-[1280px] mx-auto px-6 py-12 sm:py-16 space-y-10'}>
      {/* Header Banner */}
      <div className="surface-obsidian bg-arch-grid-dark text-white rounded-2xl p-7 sm:p-10">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="max-w-2xl space-y-3">
            <div className="text-xs font-mono text-blue-400">
              Platform Documentation · 23 Operational Modules · 11 RBAC Roles · REST &amp; Firestore
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight text-white [text-wrap:balance]">
              OpslyDesk Full Platform Documentation
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Complete technical and operational reference covering system architecture, multi-tenant
              Firestore rules, automated UTC SLA math, Gemini RAG guardrails, ITIL workflows, QR
              asset operations, and every backend API route.
            </p>
          </div>

          <div className="w-full lg:w-80 space-y-2.5 shrink-0">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search docs, APIs, roles, SLA..."
                aria-label="Search documentation"
                className="w-full ps-10 pe-3.5 py-2.5 text-sm bg-white/10 border border-white/15 rounded-lg text-white placeholder:text-slate-400 focus:outline-none focus:bg-white/15 focus:border-blue-400 transition-colors"
              />
            </div>
            {!embeddedInApp && onNavigateAuth && (
              <div className="flex items-center gap-2.5 text-xs">
                <button
                  type="button"
                  onClick={() => onNavigateAuth('login')}
                  className="flex-1 py-2 px-3.5 font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-500 transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <span>Sign In to Workspace</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateAuth('register')}
                  className="py-2 px-3.5 font-medium text-slate-200 bg-white/8 border border-white/15 rounded-lg hover:bg-white/15 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Register Org
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Split: Chapter Index + Documentation Body */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Sticky Chapter Navigation */}
        <aside
          className={`lg:col-span-3 lg:sticky ${
            embeddedInApp ? 'lg:top-4' : 'lg:top-20'
          } surface-elevated rounded-xl bg-white p-3 space-y-1`}
        >
          <div className="px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-500 border-b border-slate-100 mb-1">
            <span>Documentation Index</span>
            <span className="font-mono tabular-nums text-slate-400">{CHAPTERS.length}</span>
          </div>
          <button
            type="button"
            onClick={() => setSelectedChapter('all')}
            className={`w-full px-3 py-2 rounded-lg text-xs text-start font-medium flex items-center justify-between transition-colors cursor-pointer ${
              selectedChapter === 'all'
                ? 'bg-[#0B1120] text-white'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <span>All Sections</span>
            <span className="font-mono text-[11px] opacity-75">01–11</span>
          </button>
          {CHAPTERS.map((ch) => {
            const Icon = ch.icon;
            const active = selectedChapter === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setSelectedChapter(ch.id)}
                className={`w-full px-3 py-2 rounded-lg text-xs text-start flex items-center gap-2.5 transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-700 text-white font-semibold'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-[#0B1120]'
                }`}
              >
                <span className={`font-mono text-[11px] shrink-0 ${active ? 'text-blue-200' : 'text-slate-400'}`}>
                  {ch.num}
                </span>
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{ch.title}</span>
              </button>
            );
          })}
        </aside>

        {/* Documentation Sections */}
        <div className="lg:col-span-9 space-y-6">
          {visibleChapters.length === 0 && (
            <div className="surface-elevated rounded-xl bg-white p-10 text-center space-y-3">
              <div className="text-sm font-semibold text-[#0B1120]">
                No documentation sections matched &ldquo;{searchQuery}&rdquo;
              </div>
              <p className="text-xs text-slate-500">
                Try searching for SLA, RBAC, Gemini, Firestore, CMDB, QR, or an API route.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedChapter('all');
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1120] rounded-lg cursor-pointer"
              >
                Reset Search &amp; Filters
              </button>
            </div>
          )}

          {/* 01. Architecture & Technology Stack */}
          {isVisible('overview') && (
            <section className="surface-elevated rounded-xl bg-white p-6 sm:p-8 space-y-6">
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <div className="text-xs font-mono text-blue-700">01 · Platform Architecture</div>
                <h2 className="font-display text-xl font-bold text-[#0B1120]">
                  Architecture, Runtime &amp; Module Directory
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  OpslyDesk runs a single-origin Node.js + Express backend paired with a React 19 +
                  Tailwind CSS v4 SPA, authenticated WebSocket events, Cloud Firestore rules, and an
                  installable Workbox Progressive Web App.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-1.5">
                  <div className="font-semibold text-[#0B1120]">Frontend &amp; PWA</div>
                  <p className="text-slate-600 leading-relaxed">
                    React 19, TypeScript, Tailwind CSS v4, Lucide icons, Vite 8, and `vite-plugin-pwa`
                    offline precaching with `OfflineIndicator`.
                  </p>
                </div>
                <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-1.5">
                  <div className="font-semibold text-[#0B1120]">Backend &amp; Real-Time</div>
                  <p className="text-slate-600 leading-relaxed">
                    Express REST API (`server.ts`), WebSocket server (`/ws`), server-side SLA
                    evaluator, and SHA-256 Bearer session validation.
                  </p>
                </div>
                <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-1.5">
                  <div className="font-semibold text-[#0B1120]">Database &amp; AI</div>
                  <p className="text-slate-600 leading-relaxed">
                    Firebase Auth, Cloud Firestore (`firestore.rules`), Firebase Storage attachments,
                    and server-side `@google/genai` approved-KB RAG.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-[#0B1120]">
                    Workspace Modules ({MODULES_CATALOG.length})
                  </h3>
                  <span className="text-[11px] font-mono text-slate-500">
                    Bilingual EN (LTR) / AR (RTL)
                  </span>
                </div>
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-start border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                        <th className="py-2.5 px-3 font-semibold">Group</th>
                        <th className="py-2.5 px-3 font-semibold">Module</th>
                        <th className="py-2.5 px-3 font-semibold">Route</th>
                        <th className="py-2.5 px-3 font-semibold">Operational Purpose</th>
                        {embeddedInApp && onNavigateModule && (
                          <th className="py-2.5 px-3 text-end font-semibold">Open</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {MODULES_CATALOG.map((m) => (
                        <tr key={m.pageKey} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">{m.group}</td>
                          <td className="py-2.5 px-3 font-semibold text-[#0B1120] whitespace-nowrap">
                            {m.name}
                          </td>
                          <td className="py-2.5 px-3 font-mono text-blue-700 whitespace-nowrap">
                            /app/{m.pageKey.replace('_', '-')}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{m.purpose}</td>
                          {embeddedInApp && onNavigateModule && (
                            <td className="py-2.5 px-3 text-end whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => onNavigateModule(m.pageKey)}
                                className="text-blue-700 font-semibold hover:underline cursor-pointer"
                              >
                                Launch
                              </button>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          )}

          {/* 02. Authentication & 11-Role RBAC */}
          {isVisible('rbac') && (
            <section className="surface-elevated rounded-xl bg-white p-6 sm:p-8 space-y-6">
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <div className="text-xs font-mono text-blue-700">02 · Identity &amp; Access Control</div>
                <h2 className="font-display text-xl font-bold text-[#0B1120]">
                  Authentication Flows &amp; 11 Enterprise Roles
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Supports Firebase Authentication (Google Workspace &amp; password recovery), GitHub
                  &amp; Google OAuth 2.0 popups with verified-email checks, salted `scrypt` work-email
                  credentials, and single-use role-bound invitations.
                </p>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-start border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-3 font-semibold">Role ID</th>
                      <th className="py-2.5 px-3 font-semibold">Title (EN / AR)</th>
                      <th className="py-2.5 px-3 font-semibold">Seat</th>
                      <th className="py-2.5 px-3 font-semibold">Authorized Scope &amp; Boundaries</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ENTERPRISE_ROLES.map((r) => {
                      const consumesSeat = r.id !== 'employee' && r.id !== 'auditor';
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 px-3 font-mono font-semibold text-blue-700 whitespace-nowrap">
                            {r.id}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-semibold text-[#0B1120]">{r.label}</div>
                            <div className="text-[11px] text-slate-500">{r.labelAr}</div>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-slate-600 whitespace-nowrap">
                            {consumesSeat ? 'Specialist' : 'Free'}
                          </td>
                          <td className="py-2.5 px-3 text-slate-600">{r.scopeSummary}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 03. Service Desk, Incidents & Intake */}
          {isVisible('servicedesk') && (
            <section className="surface-elevated rounded-xl bg-white p-6 sm:p-8 space-y-5">
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <div className="text-xs font-mono text-blue-700">03 · Incident &amp; Support Desk</div>
                <h2 className="font-display text-xl font-bold text-[#0B1120]">
                  Incident Lifecycle, ITIL Priority Matrix &amp; Triage Controls
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-[#0B1120]">7-Stage Incident Lifecycle</h3>
                  <p className="text-slate-600 leading-relaxed">
                    Every incident receives a sequential workspace ticket number (`OPS-###`) and
                    transitions cleanly across:
                  </p>
                  <div className="font-mono text-[11px] text-[#0B1120] bg-slate-50 border border-slate-200 rounded-lg p-3 leading-relaxed">
                    New → Assigned → In Progress → Pending (SLA Paused) → Resolved → Closed / Cancelled
                  </div>
                  <ul className="space-y-1.5 text-slate-600 list-disc ps-4">
                    <li>
                      <strong className="text-[#0B1120]">Duplicate Detection &amp; Merge:</strong>{' '}
                      Matches incoming tickets against active queues via `/api/tickets/duplicates` and
                      consolidates timelines with `/api/tickets/merge`.
                    </li>
                    <li>
                      <strong className="text-[#0B1120]">Escalation &amp; Reopen Policy:</strong>{' '}
                      Tracks escalation levels, notifies team leads, and enforces policy-governed
                      reopen reasons.
                    </li>
                    <li>
                      <strong className="text-[#0B1120]">Public vs. Internal Notes:</strong>{' '}
                      Internal technician notes remain hidden from employees in Self-Service Portal.
                    </li>
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-[#0B1120]">
                    ITIL Impact × Urgency Matrix
                  </h3>
                  <div className="border border-slate-200 rounded-lg overflow-hidden">
                    <table className="w-full text-start border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-2 px-3 font-semibold">Impact \ Urgency</th>
                          <th className="py-2 px-3 font-semibold">Critical</th>
                          <th className="py-2 px-3 font-semibold">High</th>
                          <th className="py-2 px-3 font-semibold">Medium</th>
                          <th className="py-2 px-3 font-semibold">Low</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 font-mono">
                        <tr>
                          <td className="py-2 px-3 font-sans font-semibold text-[#0B1120]">Enterprise</td>
                          <td className="py-2 px-3 text-red-700 font-semibold">critical</td>
                          <td className="py-2 px-3 text-red-700 font-semibold">critical</td>
                          <td className="py-2 px-3 text-amber-700 font-semibold">high</td>
                          <td className="py-2 px-3 text-blue-700">medium</td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-sans font-semibold text-[#0B1120]">Department</td>
                          <td className="py-2 px-3 text-red-700 font-semibold">critical</td>
                          <td className="py-2 px-3 text-amber-700 font-semibold">high</td>
                          <td className="py-2 px-3 text-blue-700">medium</td>
                          <td className="py-2 px-3 text-slate-500">low</td>
                        </tr>
                        <tr>
                          <td className="py-2 px-3 font-sans font-semibold text-[#0B1120]">User</td>
                          <td className="py-2 px-3 text-amber-700 font-semibold">high</td>
                          <td className="py-2 px-3 text-blue-700">medium</td>
                          <td className="py-2 px-3 text-blue-700">medium</td>
                          <td className="py-2 px-3 text-slate-500">low</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Multi-channel intake from <strong className="text-[#0B1120]">Live Chat</strong>{' '}
                    and <strong className="text-[#0B1120]">User Inquiries</strong> converts directly
                    into tracked tickets while preserving full conversation transcripts.
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 04. Service Catalog, Problems & CAB Changes */}
          {isVisible('catalog_itil') && (
            <section className="surface-elevated rounded-xl bg-white p-6 sm:p-8 space-y-5">
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <div className="text-xs font-mono text-blue-700">04 · ITIL Lifecycle Modules</div>
                <h2 className="font-display text-xl font-bold text-[#0B1120]">
                  Service Catalog, Problem RCA &amp; Change Advisory Board (CAB)
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 border border-slate-200 rounded-lg space-y-2">
                  <div className="font-bold text-[#0B1120]">Service Catalog &amp; Approvals</div>
                  <p className="text-slate-600 leading-relaxed">
                    10 enterprise request templates (Hardware, Software, Email, VPN, Network, Password
                    Reset, Shared Folders, Onboarding, Offboarding, Access) with custom form fields,
                    audience gates, approval stages, and fulfillment checklists.
                  </p>
                </div>
                <div className="p-4 border border-slate-200 rounded-lg space-y-2">
                  <div className="font-bold text-[#0B1120]">Problem &amp; Known Errors</div>
                  <p className="text-slate-600 leading-relaxed">
                    Links recurring incidents to underlying Problem records (`investigating` →{' '}
                    `root_cause` → `known_error` → `resolved`), documenting Root Cause Analysis,
                    Known Error IDs, workarounds, and corrective action owners.
                  </p>
                </div>
                <div className="p-4 border border-slate-200 rounded-lg space-y-2">
                  <div className="font-bold text-[#0B1120]">Change &amp; CAB Governance</div>
                  <p className="text-slate-600 leading-relaxed">
                    Supports `standard`, `normal`, and `emergency` changes with risk &amp; impact
                    analysis, affected services, maintenance windows, rollback plan locking on
                    approval, and Post-Implementation Reviews (PIR).
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 05. Automated UTC SLA Engine */}
          {isVisible('sla') && (
            <section className="surface-elevated rounded-xl bg-white p-6 sm:p-8 space-y-5">
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <div className="text-xs font-mono text-blue-700">05 · Automated SLA Engine</div>
                <h2 className="font-display text-xl font-bold text-[#0B1120]">
                  UTC Business Calendars, Pause Credit &amp; Breach Escalation
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  All SLA timers persist as UTC timestamps and execute on the Express server
                  (`server/slaEngine.ts` + `src/lib/slaCalendar.ts`)—never relying on browser clocks.
                </p>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-start border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-3 font-semibold">Priority</th>
                      <th className="py-2.5 px-3 font-semibold">First Response</th>
                      <th className="py-2.5 px-3 font-semibold">Resolution Target</th>
                      <th className="py-2.5 px-3 font-semibold">Working Hours</th>
                      <th className="py-2.5 px-3 font-semibold">Pause on Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono">
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-red-700">P1 · critical</td>
                      <td className="py-2.5 px-3">15m</td>
                      <td className="py-2.5 px-3">4h (240m)</td>
                      <td className="py-2.5 px-3 font-sans text-slate-600">24/7 Continuous</td>
                      <td className="py-2.5 px-3 font-sans text-slate-600">Disabled by default</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-amber-700">P2 · high</td>
                      <td className="py-2.5 px-3">30m</td>
                      <td className="py-2.5 px-3">8h (480m)</td>
                      <td className="py-2.5 px-3 font-sans text-slate-600">Business Calendar</td>
                      <td className="py-2.5 px-3 font-sans text-emerald-700">Enabled (auto credit)</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-blue-700">P3 · medium</td>
                      <td className="py-2.5 px-3">4h</td>
                      <td className="py-2.5 px-3">2 business days</td>
                      <td className="py-2.5 px-3 font-sans text-slate-600">Business Calendar</td>
                      <td className="py-2.5 px-3 font-sans text-emerald-700">Enabled (auto credit)</td>
                    </tr>
                    <tr>
                      <td className="py-2.5 px-3 font-semibold text-slate-600">P4 · low</td>
                      <td className="py-2.5 px-3">8h</td>
                      <td className="py-2.5 px-3">5 business days</td>
                      <td className="py-2.5 px-3 font-sans text-slate-600">Business Calendar</td>
                      <td className="py-2.5 px-3 font-sans text-emerald-700">Enabled (auto credit)</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 06. AI Support Assistant (Gemini RAG) */}
          {isVisible('ai_rag') && (
            <section className="surface-elevated rounded-xl bg-white p-6 sm:p-8 space-y-4">
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <div className="text-xs font-mono text-blue-700">06 · Google Gemini RAG</div>
                <h2 className="font-display text-xl font-bold text-[#0B1120]">
                  IT Support Assistant Security &amp; Grounding Pipeline
                </h2>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-slate-600 leading-relaxed">
                <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-1.5">
                  <div className="font-semibold text-[#0B1120]">Approved &amp; Active KB Only</div>
                  <p>
                    `selectApprovedKnowledgeArticles` filters strictly to `status === &apos;approved&apos;`
                    and non-expired `expiresAt` articles, scoring both English and Arabic queries.
                    Draft, expired, and archived articles never enter the prompt context.
                  </p>
                </div>
                <div className="p-4 bg-slate-50/80 border border-slate-200/80 rounded-lg space-y-1.5">
                  <div className="font-semibold text-[#0B1120]">Confirmation-Gated Actions</div>
                  <p>
                    Ticket lookups are scoped via `canAccessTicket()`. The model returns a structured
                    ticket draft and summary, but incident creation and human escalation require
                    explicit user click confirmation (`/api/ai/confirm-ticket` or `/api/ai/escalate`).
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 07. IT Asset Management, QR & CMDB */}
          {isVisible('assets_cmdb') && (
            <section className="surface-elevated rounded-xl bg-white p-6 sm:p-8 space-y-4">
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <div className="text-xs font-mono text-blue-700">07 · Asset Lifecycle &amp; CMDB</div>
                <h2 className="font-display text-xl font-bold text-[#0B1120]">
                  IT Asset Tracking, QR Code Scanning &amp; CMDB Dependencies
                </h2>
              </div>
              <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                <p>
                  Tracks <strong className="text-[#0B1120]">9 asset categories</strong> (Laptop,
                  Desktop, Monitor, Printer, Server, Network Equipment, Mobile Phone, Software
                  License, Accessories) across{' '}
                  <strong className="text-[#0B1120]">6 lifecycle states</strong>:
                </p>
                <div className="font-mono text-[11px] text-[#0B1120] bg-slate-50 border border-slate-200 rounded-lg p-3">
                  Requested → Purchased → In Stock → Assigned → Maintenance → Retired
                </div>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                  <li className="p-3 border border-slate-200/80 rounded-lg">
                    <strong className="text-[#0B1120] block mb-0.5">QR Labels &amp; Scanner</strong>
                    Generates printable QR asset labels (`qrcode`) and scans live camera feeds or
                    uploaded images (`jsqr`) via `AssetQrModal`.
                  </li>
                  <li className="p-3 border border-slate-200/80 rounded-lg">
                    <strong className="text-[#0B1120] block mb-0.5">Custody, Alerts &amp; CMDB</strong>
                    Blocks duplicate serial numbers, flags expiring warranties and overdue returns,
                    and maps CMDB service impact relationships (`depends_on`, `hosts`, `routes_to`).
                  </li>
                </ul>
              </div>
            </section>
          )}

          {/* 08. Knowledge Base, Notifications & Reports */}
          {isVisible('kb_reports') && (
            <section className="surface-elevated rounded-xl bg-white p-6 sm:p-8 space-y-4">
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <div className="text-xs font-mono text-blue-700">08 · Knowledge, Alerts &amp; Reporting</div>
                <h2 className="font-display text-xl font-bold text-[#0B1120]">
                  Knowledge Governance, Notification Center &amp; CSV Reports
                </h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600 leading-relaxed">
                <div className="p-4 border border-slate-200 rounded-lg space-y-1.5">
                  <div className="font-bold text-[#0B1120]">Knowledge Base</div>
                  <p>
                    Versioned articles with approval gates (`draft` → `pending_approval` →{' '}
                    `approved`), expiration dates, tags, helpfulness votes, and full-text search.
                  </p>
                </div>
                <div className="p-4 border border-slate-200 rounded-lg space-y-1.5">
                  <div className="font-bold text-[#0B1120]">Notification Center</div>
                  <p>
                    Delivers SLA warnings, ticket assignments, approval requests, asset alerts, and
                    change notices across `in_app`, `email`, and `push` channels.
                  </p>
                </div>
                <div className="p-4 border border-slate-200 rounded-lg space-y-1.5">
                  <div className="font-bold text-[#0B1120]">Operational CSV Exports</div>
                  <p>
                    Date-range and department-filtered exports for SLA Performance, Agent Workload,
                    Asset Inventory, and Problem &amp; Change logs.
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* 09. Firestore Schema & Security Rules */}
          {isVisible('database') && (
            <section className="surface-elevated rounded-xl bg-white p-6 sm:p-8 space-y-5">
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <div className="text-xs font-mono text-blue-700">09 · Database &amp; Rules</div>
                <h2 className="font-display text-xl font-bold text-[#0B1120]">
                  Cloud Firestore Collections &amp; Security Rules (`firestore.rules`)
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Built on a default-deny root rule, strict verified-email tenant membership gate,
                  PII subcollection isolation, and append-only audit logs.
                </p>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-start border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-3 font-semibold">Collection Path</th>
                      <th className="py-2.5 px-3 font-semibold">Blueprint Entity</th>
                      <th className="py-2.5 px-3 font-semibold">Security &amp; Scoping Rule</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {FIRESTORE_COLLECTIONS.map((col) => (
                      <tr key={col.path} className="hover:bg-slate-50/70">
                        <td className="py-2 px-3 font-mono text-blue-700 whitespace-nowrap">{col.path}</td>
                        <td className="py-2 px-3 font-mono font-semibold text-[#0B1120] whitespace-nowrap">
                          {col.entity}
                        </td>
                        <td className="py-2 px-3 text-slate-600">{col.scope}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 10. REST & WebSocket API Reference */}
          {isVisible('api') && (
            <section className="surface-elevated rounded-xl bg-white p-6 sm:p-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-slate-100 pb-4">
                <div className="space-y-1">
                  <div className="text-xs font-mono text-blue-700">10 · Backend API Surface</div>
                  <h2 className="font-display text-xl font-bold text-[#0B1120]">
                    REST &amp; WebSocket Endpoints ({filteredEndpoints.length})
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-lg">
                  {(['ALL', 'GET', 'POST', 'PATCH', 'WS'] as const).map((method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setApiMethodFilter(method)}
                      className={`px-2.5 py-1 text-[11px] font-mono rounded-md transition-colors cursor-pointer ${
                        apiMethodFilter === method
                          ? 'bg-white text-[#0B1120] font-semibold shadow-2xs'
                          : 'text-slate-600 hover:text-[#0B1120]'
                      }`}
                    >
                      {method}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-start border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <th className="py-2.5 px-3 font-semibold">Method</th>
                      <th className="py-2.5 px-3 font-semibold">Endpoint Path</th>
                      <th className="py-2.5 px-3 font-semibold">Permission / Gate</th>
                      <th className="py-2.5 px-3 font-semibold">Behavior</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEndpoints.map((ep) => (
                      <tr key={`${ep.method}-${ep.path}`} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono font-bold whitespace-nowrap">
                          <span
                            className={
                              ep.method === 'GET'
                                ? 'text-emerald-700'
                                : ep.method === 'POST'
                                  ? 'text-blue-700'
                                  : ep.method === 'PATCH'
                                    ? 'text-amber-700'
                                    : ep.method === 'DELETE'
                                      ? 'text-red-700'
                                      : 'text-indigo-700'
                            }
                          >
                            {ep.method}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-[#0B1120] whitespace-nowrap">
                          {ep.path}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-500 whitespace-nowrap">
                          {ep.gate}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">{ep.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* 11. Environment, Testing & Release */}
          {isVisible('deployment') && (
            <section className="surface-elevated rounded-xl bg-white p-6 sm:p-8 space-y-5">
              <div className="space-y-1 border-b border-slate-100 pb-4">
                <div className="text-xs font-mono text-blue-700">11 · Operations &amp; Release</div>
                <h2 className="font-display text-xl font-bold text-[#0B1120]">
                  Environment Configuration, Tests &amp; Production Build
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0B1120] flex items-center gap-1.5">
                      <FileCode2 className="w-3.5 h-3.5 text-blue-700" />
                      Environment Variables (`.env.example`)
                    </span>
                    <CopySnippetButton
                      text={`GEMINI_API_KEY=\nAPP_URL=\nGITHUB_CLIENT_ID=\nGITHUB_CLIENT_SECRET=\nGOOGLE_CLIENT_ID=\nGOOGLE_CLIENT_SECRET=\nWHOP_API_KEY=\nWHOP_WEBHOOK_SECRET=\nWHOP_COMPANY_ID=\nSLA_CRON_SECRET=`}
                    />
                  </div>
                  <pre className="p-4 bg-[#0B1120] text-slate-200 rounded-lg font-mono text-[11px] leading-relaxed overflow-x-auto">
{`GEMINI_API_KEY=...          # Server-side Gemini RAG key
APP_URL=https://...         # Origin for OAuth callbacks
GITHUB_CLIENT_ID=...        # Optional GitHub OAuth SSO
GITHUB_CLIENT_SECRET=...
GOOGLE_CLIENT_ID=...        # Optional Google OAuth SSO
GOOGLE_CLIENT_SECRET=...
WHOP_API_KEY=...            # Optional live Whop billing
WHOP_WEBHOOK_SECRET=...     # Whop ws_... webhook verification
WHOP_COMPANY_ID=...         # Optional Whop biz_... company ID`}
                  </pre>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#0B1120] flex items-center gap-1.5">
                      <Terminal className="w-3.5 h-3.5 text-blue-700" />
                      Verification &amp; Release Commands
                    </span>
                    <CopySnippetButton
                      text={`npm run lint\nnpx tsx --test tests/itsm.test.ts\nnpm run build\nnpm start`}
                    />
                  </div>
                  <pre className="p-4 bg-[#0B1120] text-slate-200 rounded-lg font-mono text-[11px] leading-relaxed overflow-x-auto">
{`npm run dev                 # Express + Vite + WS (port 3000)
npm run lint                # TypeScript strict check (tsc)
npx tsx --test tests/itsm.test.ts   # ITIL/SLA/RBAC/RAG tests
npm run build               # Production Vite + PWA bundle
npm start                   # Production Node server`}
                  </pre>
                </div>
              </div>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 border-t border-slate-100">
                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                    Firestore Default-Deny Active
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-blue-700" />
                    EN (LTR) &amp; AR (RTL) Supported
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-slate-600" />
                    Server-Enforced RBAC
                  </span>
                </div>
                <span className="font-mono text-[11px]">
                  Markdown docs: README.md · docs/*.md
                </span>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
