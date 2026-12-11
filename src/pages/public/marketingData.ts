import {
  BarChart3,
  Bot,
  Database,
  GitPullRequest,
  PackageCheck,
  Ticket as TicketIcon,
} from 'lucide-react';
import type {PublicPageSlug} from '../../lib/router';

export const CAPABILITIES = [
  {
    num: '01',
    title: 'Executive Dashboard & SLA Engine',
    slug: 'overview',
    icon: BarChart3,
    summary:
      'Monitor open, pending, and critical incidents alongside live SLA compliance percentages, breach escalations, agent workload, and multi-timezone holiday calendars.',
    highlights: [
      'Real-time ticket volume, department, category, and priority breakdowns',
      'Server-side UTC SLA engine with pause/resume on Pending status',
      'Business-hours calendars with regional holidays and automatic escalation',
    ],
  },
  {
    num: '02',
    title: 'ITIL Incident & Service Request Desk',
    slug: 'tickets',
    icon: TicketIcon,
    summary:
      'Manage full 7-stage incident lifecycles with Impact × Urgency priority calculation, duplicate detection, escalations, policy-governed reopening, and service catalog workflows.',
    highlights: [
      'Auto-calculated P1–P4 priority matrix and duplicate incident matching',
      'Configurable service catalog forms with multi-stage approvals & fulfillment tasks',
      'Internal notes, public replies, attachments, CSAT feedback, and audit history',
    ],
  },
  {
    num: '03',
    title: 'IT Support AI Assistant (Gemini RAG)',
    slug: 'ai_assistant',
    icon: Bot,
    summary:
      'Deliver instant troubleshooting grounded strictly in approved, non-expired internal knowledge articles with confirmation-gated incident creation and agent handoff.',
    highlights: [
      'Retrieval-Augmented Generation restricted to approved internal KB articles',
      'Authorized ticket status lookups scoped strictly to the signed-in employee',
      'Human-confirmed incident creation passing full conversation summaries to IT',
    ],
  },
  {
    num: '04',
    title: 'Change Control & Problem Management',
    slug: 'changes',
    icon: GitPullRequest,
    summary:
      'Coordinate Standard, Normal, and Emergency changes with CAB risk analysis, locked rollback plans, maintenance calendars, and root-cause Known Error records.',
    highlights: [
      'Immutable implementation and rollback plans locked after CAB approval',
      'Impact analysis, affected services mapping, and Post-Implementation Reviews',
      'Problem root-cause tracking, Known Error IDs, and corrective action checklists',
    ],
  },
  {
    num: '05',
    title: 'IT Asset Management, QR & CMDB',
    slug: 'assets_cmdb',
    icon: Database,
    summary:
      'Track 9 hardware and software asset classes through 6 lifecycle stages with QR label generation, device camera scanning, custody transfers, and CMDB blast-radius maps.',
    highlights: [
      'Printable asset QR labels and live camera/image QR code lookup',
      'Duplicate serial detection, warranty expiration, and overdue return alerts',
      'Multi-hop transitive CMDB dependency graph for outage impact analysis',
    ],
  },
  {
    num: '06',
    title: 'Reports, Notifications & Enterprise RBAC',
    slug: 'reports',
    icon: PackageCheck,
    summary:
      'Enforce 11 enterprise IT roles across frontend, API, and Firestore security rules while exporting SLA, workload, asset custody, and audit reports to CSV.',
    highlights: [
      '11 specialized roles from Super Administrator and IT Manager to Auditor & Employee',
      'Full English and Arabic bilingual UI with automatic RTL layout mirroring',
      'Installable Progressive Web App for desktop, iOS, and Android browsers',
    ],
  },
];

export const WORKSPACE_SHOWCASE = [
  {
    id: 'sla',
    step: '01',
    name: 'Automated SLA Clock Engine',
    route: '/app/sla',
    summary:
      'Every ticket receives response and resolution deadlines calculated in UTC against regional business calendars, public holidays, and Pending pause rules.',
    metricLabel: 'Default P1–P4 SLA Targets',
    metricValue: '15m / 30m / 4h / 8h response',
  },
  {
    id: 'incident',
    step: '02',
    name: 'ITIL Priority & Triage Matrix',
    route: '/app/tickets',
    summary:
      'Impact and Urgency inputs automatically compute P1–P4 priority, match duplicate incidents before submission, and trigger keyword routing rules.',
    metricLabel: 'Incident Lifecycle',
    metricValue: '7 ITIL stages + 14d reopen policy',
  },
  {
    id: 'ai',
    step: '03',
    name: 'Knowledge-Grounded AI Support',
    route: '/app/ai-assistant',
    summary:
      'Employees receive step-by-step guidance cited directly from approved KB articles. Unresolved issues escalate into confirmed incidents with full handoff context.',
    metricLabel: 'Knowledge Grounding',
    metricValue: 'Approved & non-expired KB only',
  },
  {
    id: 'assets',
    step: '04',
    name: 'Asset QR Tags & CMDB Impact',
    route: '/app/assets-cmdb',
    summary:
      'Generate and scan physical QR hardware tags, log maintenance and audits, track expiring warranties, and trace multi-hop CMDB blast radius in one view.',
    metricLabel: 'Asset Coverage',
    metricValue: '9 asset classes · 6 lifecycle states',
  },
];

export const SOLUTIONS = [
  {
    num: '01',
    title: 'Internal Corporate IT Departments',
    audience: '50–5,000+ Employees',
    description:
      'Give employees a clean bilingual self-service portal and AI Support Assistant while routing incidents, service requests, and approvals to specialist IT groups.',
    points: ['Employee self-service portal', '11-role RBAC isolation', 'Bilingual EN / AR RTL'],
  },
  {
    num: '02',
    title: 'Infrastructure & Change Advisory Teams',
    audience: 'CAB & SRE Operations',
    description:
      'Protect production stability with risk-scored change approvals, locked rollback procedures, maintenance calendars, Known Error records, and CMDB impact graphs.',
    points: ['Locked CAB plans', 'Transitive blast radius', 'Post-implementation reviews'],
  },
  {
    num: '03',
    title: 'Hardware Custody & Asset Operations',
    audience: 'IT Asset & Procurement',
    description:
      'Eliminate spreadsheet drift with unique asset codes, QR tag scanning, custody transfers, return deadlines, maintenance cost logs, and warranty expiration alerts.',
    points: ['QR label & camera scan', 'Duplicate serial blocking', 'Warranty & audit tracking'],
  },
  {
    num: '04',
    title: 'Multi-Tenant MSP & Subsidiary Desks',
    audience: 'Tenant-Isolated Workspaces',
    description:
      'Each organization operates inside an isolated workspace with independent teams, SLA calendars, knowledge bases, Firestore rules, and Whop seat allowances.',
    points: ['Strict tenant boundaries', 'Custom SLA calendars', 'Immutable audit trails'],
  },
];

export const COMPARISON_ROWS: Array<{
  label: string;
  starter: string;
  growth: string;
  enterprise: string;
}> = [
  {label: 'Active specialist seats', starter: 'Up to 5 seats', growth: 'Up to 25 seats', enterprise: 'Up to 150 seats'},
  {label: 'Monthly ticket allowance', starter: '250 tickets / mo', growth: '3,000 tickets / mo', enterprise: '30,000 tickets / mo'},
  {label: 'Employee self-service accounts', starter: 'Unlimited', growth: 'Unlimited', enterprise: 'Unlimited'},
  {label: '11-Role Enterprise RBAC Matrix', starter: 'Standard roles', growth: 'Custom per module', enterprise: 'Custom + Auditor'},
  {label: 'Business-hours & holiday SLA engine', starter: 'Included', growth: 'Multi-timezone', enterprise: 'Custom calendars'},
  {label: 'IT Support AI (Approved-KB RAG)', starter: 'Included', growth: 'Included', enterprise: 'Priority quota'},
  {label: 'IT Asset QR & CMDB dependency map', starter: 'Up to 250 assets', growth: 'Up to 2,500 assets', enterprise: 'Unlimited assets'},
  {label: 'Billing & tenant administration', starter: 'Whop Portal', growth: 'Whop Portal', enterprise: 'Whop + Invoice'},
];

export const SECURITY_MATRIX_ROWS = [
  {
    capability: 'Submit own tickets, service requests & use AI Support',
    admin: 'Full',
    manager: 'Full',
    agent: 'Full',
    employee: 'Own scope',
    auditor: 'Read-only',
  },
  {
    capability: 'Triage queues, internal notes, SLAs & routing rules',
    admin: 'Full',
    manager: 'Full',
    agent: 'Assigned & team',
    employee: 'Restricted',
    auditor: 'Read-only',
  },
  {
    capability: 'Approve service catalog requests & CAB change gates',
    admin: 'Full',
    manager: 'Full',
    agent: 'Restricted',
    employee: 'Restricted',
    auditor: 'Read-only',
  },
  {
    capability: 'Manage IT assets, transfers, warranties & CMDB links',
    admin: 'Full',
    manager: 'Full',
    agent: 'Asset / Tech',
    employee: 'Assigned only',
    auditor: 'Read-only',
  },
  {
    capability: 'Configure 11-role RBAC matrix, org & billing settings',
    admin: 'Full Control',
    manager: 'View only',
    agent: 'Restricted',
    employee: 'Restricted',
    auditor: 'Audit trail only',
  },
];

export const PUBLIC_NAV_PAGES: Array<{page: PublicPageSlug; label: string; href: string}> = [
  {page: 'capabilities', label: 'Capabilities', href: '/capabilities'},
  {page: 'solutions', label: 'Solutions', href: '/solutions'},
  {page: 'pricing', label: 'Pricing', href: '/pricing'},
  {page: 'security', label: 'Security', href: '/security'},
  {page: 'docs', label: 'Docs', href: '/docs'},
];

export const LANDING_IMPACT_METRICS = [
  {
    value: '99.4%',
    unit: 'SLA Adherence in 90 Days',
    detail: 'Achieved using timezone-aware business calendars and automated Pending pause rules.',
  },
  {
    value: '-42%',
    unit: 'Mean Time to Resolution',
    detail: 'Measured across P1–P3 incidents routed via Impact × Urgency prioritization.',
  },
  {
    value: '64%',
    unit: 'Tier-0 Self-Service Deflection',
    detail: 'Resolved by approved-KB Gemini RAG before human ticket escalation is required.',
  },
  {
    value: '100%',
    unit: 'Custody & CAB Audit Trail',
    detail: 'Every hardware QR scan, approval gate, and permission change logged with UTC actor.',
  },
];

export const LANDING_TESTIMONIALS = [
  {
    quote:
      'Before consolidating onto OpslyDesk, our London and Riyadh service desks tracked SLAs in spreadsheets. Within six weeks, regional holiday calendars and automated escalation cut missed P2 targets by 68%.',
    author: 'Hannah Lindqvist',
    role: 'VP of Corporate Infrastructure',
    org: 'Meridian Logistics Group (1,400 employees)',
  },
  {
    quote:
      'Our external auditors used to spend days reconciling asset spreadsheets and CAB sign-offs. Now we grant read-only Auditor access to immutable Firestore audit trails and QR custody logs in one minute.',
    author: 'Tariq Al-Mansoor',
    role: 'Director of IT Governance & Risk',
    org: 'Gulf Horizon Financial',
  },
];
