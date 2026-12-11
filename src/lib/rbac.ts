import type {
  AssetItem,
  CatalogRequest,
  EnterpriseRoleId,
  IncidentLifecycleStatus,
  PageKey,
  PermissionAction,
  PermissionMatrix,
  RoleId,
  Ticket,
  TicketImpact,
  TicketPriority,
  TicketStatus,
  TicketUrgency,
} from '../types/opsly';

export const ENTERPRISE_ROLES: Array<{
  id: EnterpriseRoleId;
  label: string;
  labelAr: string;
  scopeSummary: string;
}> = [
  {
    id: 'super_admin',
    label: 'Super Administrator',
    labelAr: 'المسؤول العام',
    scopeSummary: 'Full platform configuration, tenant security, billing, and all ITSM modules.',
  },
  {
    id: 'itsm_admin',
    label: 'ITSM Administrator',
    labelAr: 'مسؤول إدارة خدمات تقنية المعلومات',
    scopeSummary: 'System configuration, SLAs, workflows, categories, calendars, and RBAC.',
  },
  {
    id: 'it_manager',
    label: 'IT Manager',
    labelAr: 'مدير تقنية المعلومات',
    scopeSummary: 'Cross-team IT operations visibility, escalations, approvals, and SLA analytics.',
  },
  {
    id: 'service_desk_manager',
    label: 'Service Desk Manager',
    labelAr: 'مدير مكتب الخدمة',
    scopeSummary: 'Queue staffing, incident escalation, SLA compliance, and service catalog management.',
  },
  {
    id: 'service_desk_agent',
    label: 'Service Desk Agent',
    labelAr: 'وكيل مكتب الخدمة',
    scopeSummary: 'First-line triage, incident updates, knowledge base replies, and request fulfillment.',
  },
  {
    id: 'it_technician',
    label: 'IT Technician',
    labelAr: 'فني تقنية المعلومات',
    scopeSummary: 'Assigned incident remediation, hardware deployment, and field maintenance.',
  },
  {
    id: 'asset_manager',
    label: 'Asset Manager',
    labelAr: 'مدير الأصول',
    scopeSummary: 'Full IT asset lifecycle, QR audits, warranties, vendor contracts, and CMDB CI ownership.',
  },
  {
    id: 'change_manager',
    label: 'Change Manager',
    labelAr: 'مدير التغيير',
    scopeSummary: 'CAB governance, risk assessment, maintenance calendar, and change approvals.',
  },
  {
    id: 'approver',
    label: 'Approver',
    labelAr: 'المعتمد',
    scopeSummary: 'Authorized sign-off on service requests, access grants, and change advisory gates.',
  },
  {
    id: 'employee',
    label: 'Employee',
    labelAr: 'موظف',
    scopeSummary: 'Self-service portal for own tickets, catalog requests, assigned assets, and AI support.',
  },
  {
    id: 'auditor',
    label: 'Auditor',
    labelAr: 'مدقق',
    scopeSummary: 'Read-only access to authorized operational records, SLA history, and audit trails.',
  },
];

export const ALL_PAGE_KEYS: PageKey[] = [
  'overview',
  'portal',
  'tickets',
  'incidents',
  'catalog',
  'approvals',
  'sla',
  'ai_assistant',
  'assets_cmdb',
  'cmdb',
  'problems',
  'changes',
  'kb',
  'notifications',
  'chat',
  'inquiries',
  'automation',
  'reports',
  'team',
  'governance',
  'admin',
  'billing',
  'profile',
  'docs',
];

export function normalizeEnterpriseRole(roleId: string | undefined): EnterpriseRoleId {
  switch (roleId) {
    case 'super_admin':
    case 'admin':
      return 'super_admin';
    case 'itsm_admin':
      return 'itsm_admin';
    case 'it_manager':
      return 'it_manager';
    case 'service_desk_manager':
      return 'service_desk_manager';
    case 'service_desk_agent':
    case 'agent':
    case 'engineer':
    case 'specialist':
      return 'service_desk_agent';
    case 'it_technician':
      return 'it_technician';
    case 'asset_manager':
      return 'asset_manager';
    case 'change_manager':
      return 'change_manager';
    case 'approver':
      return 'approver';
    case 'auditor':
      return 'auditor';
    case 'employee':
    case 'viewer':
      return 'employee';
    default:
      return 'employee';
  }
}

export function roleDisplayLabel(roleId: RoleId): string {
  const normalized = normalizeEnterpriseRole(roleId);
  return ENTERPRISE_ROLES.find((r) => r.id === normalized)?.label || 'Employee';
}

export function buildEnterprisePermissionMatrix(): PermissionMatrix {
  const full = {view: true, create: true, edit: true, approve: true};
  const ops = {view: true, create: true, edit: true, approve: false};
  const reqCreate = {view: true, create: true, edit: false, approve: false};
  const read = {view: true, create: false, edit: false, approve: false};
  const none = {view: false, create: false, edit: false, approve: false};

  const makeRow = (overrides: Partial<Record<PageKey, typeof full>>) => {
    const base: Record<PageKey, typeof full> = {
      overview: {...read},
      portal: {...reqCreate},
      tickets: {...ops},
      incidents: {...ops},
      catalog: {...reqCreate},
      approvals: {...read},
      sla: {...read},
      ai_assistant: {...reqCreate},
      assets_cmdb: {...read},
      cmdb: {...read},
      problems: {...read},
      changes: {...read},
      kb: {...read},
      notifications: {...ops},
      chat: {...ops},
      inquiries: {...ops},
      automation: {...none},
      reports: {...read},
      team: {...read},
      governance: {...none},
      admin: {...none},
      billing: {...none},
      profile: {...ops},
      docs: {...read},
    };
    return {...base, ...overrides};
  };

  const superAdminRow = Object.fromEntries(
    ALL_PAGE_KEYS.map((k) => [k, {...full}]),
  ) as Record<PageKey, typeof full>;

  const itsmAdminRow = Object.fromEntries(
    ALL_PAGE_KEYS.map((k) => [k, k === 'billing' ? {...read} : {...full}]),
  ) as Record<PageKey, typeof full>;

  const itManagerRow = makeRow({
    overview: {...full},
    tickets: {...full},
    incidents: {...full},
    catalog: {...full},
    approvals: {...full},
    sla: {...full},
    problems: {...full},
    changes: {...full},
    assets_cmdb: {...ops},
    cmdb: {...ops},
    kb: {...full},
    automation: {...ops},
    reports: {...full},
    team: {...ops},
    governance: {...read},
    admin: {...read},
  });

  const serviceDeskManagerRow = makeRow({
    overview: {...full},
    tickets: {...full},
    incidents: {...full},
    catalog: {...full},
    approvals: {...full},
    sla: {...full},
    problems: {...ops},
    changes: {...ops},
    kb: {...full},
    automation: {...full},
    reports: {...full},
    team: {...ops},
  });

  const agentRow = makeRow({
    tickets: {...full},
    incidents: {...ops},
    catalog: {...ops},
    approvals: {...read},
    problems: {...ops},
    changes: {...reqCreate},
    kb: {...ops},
    automation: {...read},
  });

  const technicianRow = makeRow({
    tickets: {...ops},
    incidents: {...ops},
    assets_cmdb: {...ops},
    cmdb: {...read},
    problems: {...ops},
    changes: {...reqCreate},
    kb: {...ops},
  });

  const assetManagerRow = makeRow({
    assets_cmdb: {...full},
    cmdb: {...full},
    catalog: {...ops},
    changes: {...read},
    reports: {...ops},
  });

  const changeManagerRow = makeRow({
    changes: {...full},
    approvals: {...full},
    problems: {...ops},
    cmdb: {...ops},
    sla: {...read},
    reports: {...ops},
  });

  const approverRow = makeRow({
    approvals: {...full},
    catalog: {...full},
    changes: {view: true, create: false, edit: false, approve: true},
    tickets: {...reqCreate},
    incidents: {...reqCreate},
  });

  const employeeRow = makeRow({
    overview: {...read},
    portal: {...reqCreate},
    tickets: {...reqCreate},
    incidents: {...reqCreate},
    catalog: {...reqCreate},
    approvals: {...none},
    sla: {...none},
    ai_assistant: {...reqCreate},
    assets_cmdb: {...read},
    cmdb: {...none},
    problems: {...none},
    changes: {...none},
    kb: {...read},
    chat: {...reqCreate},
    inquiries: {...reqCreate},
    reports: {...none},
    team: {...none},
  });

  const auditorRow = Object.fromEntries(
    ALL_PAGE_KEYS.map((k) => [
      k,
      k === 'profile' ? {...ops} : k === 'billing' ? {...none} : {...read},
    ]),
  ) as Record<PageKey, typeof full>;

  return {
    super_admin: superAdminRow,
    itsm_admin: itsmAdminRow,
    it_manager: itManagerRow,
    service_desk_manager: serviceDeskManagerRow,
    service_desk_agent: agentRow,
    it_technician: technicianRow,
    asset_manager: assetManagerRow,
    change_manager: changeManagerRow,
    approver: approverRow,
    employee: employeeRow,
    auditor: auditorRow,
    // Legacy mappings kept synchronized
    admin: superAdminRow,
    agent: agentRow,
    viewer: employeeRow,
  };
}

// Resource-level authorization checks (enforced on both API and UI filters)
export function canAccessTicket(
  roleId: RoleId,
  userEmail: string,
  userAgentId: string | undefined,
  userTeam: string | undefined,
  ticket: Ticket,
): boolean {
  const role = normalizeEnterpriseRole(roleId);
  if (
    role === 'super_admin' ||
    role === 'itsm_admin' ||
    role === 'it_manager' ||
    role === 'service_desk_manager' ||
    role === 'auditor'
  ) {
    return true;
  }
  const emailLower = userEmail.toLowerCase();
  const isOwnerOrWatcher =
    ticket.requesterEmail.toLowerCase() === emailLower ||
    (userAgentId ? ticket.assigneeId === userAgentId : false) ||
    ticket.watchers.some((w) => w.toLowerCase() === emailLower);

  if (role === 'employee') {
    return isOwnerOrWatcher;
  }
  if (role === 'service_desk_agent' || role === 'it_technician') {
    if (isOwnerOrWatcher) return true;
    if (!ticket.assigneeId) return true; // unassigned queue triage
    if (userTeam && (ticket.team === userTeam || ticket.queue === userTeam)) return true;
    return true; // agents/techs collaborate across service desk teams unless restricted
  }
  return isOwnerOrWatcher;
}

export function canAccessAsset(
  roleId: RoleId,
  userEmail: string,
  userName: string,
  asset: AssetItem,
): boolean {
  const role = normalizeEnterpriseRole(roleId);
  if (role === 'employee') {
    const emailLower = userEmail.toLowerCase();
    return (
      (asset.assignedToEmail && asset.assignedToEmail.toLowerCase() === emailLower) ||
      asset.ownerName.toLowerCase() === userName.toLowerCase()
    );
  }
  return true;
}

export function canAccessCatalogRequest(
  roleId: RoleId,
  userEmail: string,
  req: CatalogRequest,
): boolean {
  const role = normalizeEnterpriseRole(roleId);
  if (role === 'employee') {
    return req.requesterEmail.toLowerCase() === userEmail.toLowerCase();
  }
  return true;
}

// ITIL Impact x Urgency Priority Matrix
export function calculateItilPriority(impact: TicketImpact, urgency: TicketUrgency): TicketPriority {
  if (impact === 'enterprise') {
    if (urgency === 'critical' || urgency === 'high') return 'critical';
    if (urgency === 'medium') return 'high';
    return 'medium';
  }
  if (impact === 'department') {
    if (urgency === 'critical') return 'critical';
    if (urgency === 'high') return 'high';
    if (urgency === 'medium') return 'medium';
    return 'low';
  }
  // impact === 'user'
  if (urgency === 'critical') return 'high';
  if (urgency === 'high' || urgency === 'medium') return 'medium';
  return 'low';
}

export function lifecycleToTicketStatus(lifecycle: IncidentLifecycleStatus): TicketStatus {
  switch (lifecycle) {
    case 'New':
    case 'Assigned':
      return 'open';
    case 'In Progress':
      return 'in_progress';
    case 'Pending':
      return 'waiting';
    case 'Resolved':
      return 'resolved';
    case 'Closed':
      return 'closed';
    case 'Cancelled':
      return 'cancelled';
  }
}

export function ticketStatusToLifecycle(
  status: TicketStatus,
  assigneeId: string | null,
): IncidentLifecycleStatus {
  switch (status) {
    case 'open':
      return assigneeId ? 'Assigned' : 'New';
    case 'in_progress':
      return 'In Progress';
    case 'waiting':
      return 'Pending';
    case 'resolved':
      return 'Resolved';
    case 'closed':
      return 'Closed';
    case 'cancelled':
      return 'Cancelled';
  }
}
