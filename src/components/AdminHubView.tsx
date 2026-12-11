import {
  Activity,
  ArrowUpRight,
  Building2,
  Check,
  Copy,
  CreditCard,
  Globe,
  Link2,
  MapPin,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Truck,
  UserCheck,
  UserPlus,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {useI18n} from '../i18n/I18nContext';
import {formatRelativeTime} from '../lib/opslyFormat';
import {ENTERPRISE_ROLES, normalizeEnterpriseRole} from '../lib/rbac';
import type {
  Agent,
  AuditEntry,
  ChangeRecord,
  DepartmentRecord,
  LocationRecord,
  OrganizationInvitation,
  OrganizationSummary,
  PageKey,
  RoleId,
  SubscriptionPlan,
  SupportGroupRecord,
  Ticket,
  VendorRecord,
  WorkspaceSubscription,
} from '../types/opsly';
import {AgentAvatar} from './AgentAvatar';

interface AdminHubViewProps {
  organization: OrganizationSummary;
  activeAgent: Agent;
  agents: Agent[];
  tickets: Ticket[];
  changes: ChangeRecord[];
  invitations: OrganizationInvitation[];
  departments: DepartmentRecord[];
  locations: LocationRecord[];
  supportGroups: SupportGroupRecord[];
  vendors: VendorRecord[];
  teams: string[];
  auditLog: AuditEntry[];
  plans: SubscriptionPlan[];
  subscription: WorkspaceSubscription;
  canAdmin: boolean;
  onNavigateTab: (tab: PageKey) => void;
  onUpdateOrg: (payload: {
    name?: string;
    timezone?: string;
    defaultLanguage?: 'en' | 'ar';
  }) => Promise<void>;
  onProvisionUser: (payload: {
    name: string;
    email: string;
    password?: string;
    roleId: RoleId;
    team: string;
    department?: string;
    location?: string;
    jobTitle?: string;
  }) => Promise<void>;
  onUpdateMemberRole: (agentId: string, roleId: RoleId) => Promise<void>;
  onToggleSeat: (agentId: string, activeSeat: boolean) => Promise<void>;
  onDeleteMember: (agentId: string) => Promise<void>;
  onCreateInvitation: (payload: {
    roleId: RoleId;
    team: string;
    invitedEmail?: string;
  }) => Promise<OrganizationInvitation>;
  onRevokeInvitation: (invId: string) => Promise<void>;
  onCreateDepartment: (payload: Omit<DepartmentRecord, 'id'>) => Promise<void>;
  onDeleteDepartment: (id: string) => Promise<void>;
  onCreateLocation: (payload: Omit<LocationRecord, 'id'>) => Promise<void>;
  onDeleteLocation: (id: string) => Promise<void>;
  onCreateSupportGroup: (payload: Omit<SupportGroupRecord, 'id'>) => Promise<void>;
  onDeleteSupportGroup: (id: string) => Promise<void>;
  onCreateVendor: (payload: Omit<VendorRecord, 'id'>) => Promise<void>;
  onDeleteVendor: (id: string) => Promise<void>;
}

export function AdminHubView({
  organization,
  activeAgent,
  agents,
  tickets,
  changes,
  invitations,
  departments,
  locations,
  supportGroups,
  vendors,
  teams,
  auditLog,
  plans,
  subscription,
  canAdmin,
  onNavigateTab,
  onUpdateOrg,
  onProvisionUser,
  onUpdateMemberRole,
  onToggleSeat,
  onDeleteMember,
  onCreateInvitation,
  onRevokeInvitation,
  onCreateDepartment,
  onDeleteDepartment,
  onCreateLocation,
  onDeleteLocation,
  onCreateSupportGroup,
  onDeleteSupportGroup,
  onCreateVendor,
  onDeleteVendor,
}: AdminHubViewProps) {
  const {t, setLang} = useI18n();
  const [tab, setTab] = useState<'overview' | 'users' | 'directory' | 'vendors' | 'org'>('overview');

  // Users & Access filter + provision modal state
  const [userSearch, setUserSearch] = useState('');
  const [userGroupFilter, setUserGroupFilter] = useState<'all' | 'end_users' | 'staff'>('all');
  const [provisionOpen, setProvisionOpen] = useState(false);
  const [provName, setProvName] = useState('');
  const [provEmail, setProvEmail] = useState('');
  const [provPassword, setProvPassword] = useState('');
  const [provRole, setProvRole] = useState<RoleId>('employee');
  const [provTeam, setProvTeam] = useState(teams[0] || 'Core Triage');
  const [provDept, setProvDept] = useState(departments[0]?.name || 'Operations');
  const [provLoc, setProvLoc] = useState(locations[0]?.name || 'HQ');
  const [provTitle, setProvTitle] = useState('');
  const [provBusy, setProvBusy] = useState(false);

  // Quick invite state
  const [invRole, setInvRole] = useState<RoleId>('employee');
  const [invTeam, setInvTeam] = useState(teams[0] || 'End Users');
  const [invEmail, setInvEmail] = useState('');
  const [invBusy, setInvBusy] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Org settings
  const [orgName, setOrgName] = useState(organization.name);
  const [orgTz, setOrgTz] = useState(organization.timezone || 'UTC');
  const [orgLang, setOrgLang] = useState<'en' | 'ar'>(organization.defaultLanguage || 'en');
  const [orgSaving, setOrgSaving] = useState(false);

  // Directory creation forms
  const [deptName, setDeptName] = useState('');
  const [deptManager, setDeptManager] = useState('');
  const [deptCost, setDeptCost] = useState('');
  const [deptLoc, setDeptLoc] = useState('');

  const [locName, setLocName] = useState('');
  const [locCity, setLocCity] = useState('');
  const [locCountry, setLocCountry] = useState('');
  const [locTz, setLocTz] = useState('UTC');

  const [grpName, setGrpName] = useState('');
  const [grpLead, setGrpLead] = useState('');
  const [grpEmail, setGrpEmail] = useState('');

  const [vndName, setVndName] = useState('');
  const [vndEmail, setVndEmail] = useState('');
  const [vndPhone, setVndPhone] = useState('');
  const [vndContract, setVndContract] = useState('');

  const activePlan = useMemo(
    () => plans.find((p) => p.id === subscription.planId) || plans[1] || plans[0],
    [plans, subscription.planId],
  );

  const endUsersCount = useMemo(
    () => agents.filter((a) => normalizeEnterpriseRole(a.roleId) === 'employee').length,
    [agents],
  );

  const activeSeatsCount = useMemo(() => agents.filter((a) => a.activeSeat).length, [agents]);

  const atRiskOrBreachedCount = useMemo(
    () =>
      tickets.filter(
        (tk) =>
          tk.status !== 'resolved' &&
          tk.status !== 'closed' &&
          (tk.slaFlag === 'breached' || tk.slaFlag === 'at_risk'),
      ).length,
    [tickets],
  );

  const pendingChangesCount = useMemo(
    () => changes.filter((c) => c.status === 'pending_approval').length,
    [changes],
  );

  const filteredAgents = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return agents.filter((ag) => {
      const role = normalizeEnterpriseRole(ag.roleId);
      if (userGroupFilter === 'end_users' && role !== 'employee') return false;
      if (userGroupFilter === 'staff' && role === 'employee') return false;
      if (!q) return true;
      return (
        ag.name.toLowerCase().includes(q) ||
        ag.email.toLowerCase().includes(q) ||
        ag.role.toLowerCase().includes(q) ||
        ag.team.toLowerCase().includes(q) ||
        (ag.department || '').toLowerCase().includes(q)
      );
    });
  }, [agents, userSearch, userGroupFilter]);

  function copyInviteLink(inv: OrganizationInvitation) {
    const url = `${window.location.origin}/auth/invite?invite=${encodeURIComponent(inv.token)}`;
    navigator.clipboard?.writeText(url);
    setCopiedId(inv.id);
    setTimeout(() => setCopiedId((prev) => (prev === inv.id ? null : prev)), 2000);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Admin Panel · Tenant Governance &amp; User Control</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            {t('page_admin')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Provision End Users and IT staff, assign 11-role RBAC permissions, manage directory sites, and govern tenant security.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
          {canAdmin && (
            <button
              type="button"
              onClick={() => {
                setTab('users');
                setProvisionOpen(true);
              }}
              className="ops-btn-primary"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add User / End User</span>
            </button>
          )}
          <div className="ops-segmented overflow-x-auto">
            {(
              [
                {id: 'overview', label: 'Control Center'},
                {id: 'users', label: `Users & End Users (${agents.length})`},
                {id: 'directory', label: 'Depts · Sites · Groups'},
                {id: 'vendors', label: `Vendors (${vendors.length})`},
                {id: 'org', label: 'Tenant & Security'},
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`ops-segmented-btn ${
                  tab === item.id ? 'ops-segmented-btn-active' : ''
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* TAB 1: CONTROL CENTER OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <button
              type="button"
              onClick={() => {
                setUserGroupFilter('staff');
                setTab('users');
              }}
              className="surface-elevated card-interactive rounded-xl p-5 text-start cursor-pointer"
            >
              <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-slate-500">
                Licensed Staff Seats
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="font-display text-2xl font-bold text-[#0B1120] tabular-nums">
                  {activeSeatsCount}
                  <span className="text-sm font-mono font-normal text-slate-400">
                    {' '}
                    / {activePlan?.maxActiveAgents ?? 15}
                  </span>
                </span>
                <UserCheck className="w-4 h-4 text-blue-700" />
              </div>
              <div className="text-xs text-slate-500 mt-1.5">
                {activePlan?.name || 'Growth'} Plan · Click to manage seats
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setUserGroupFilter('end_users');
                setTab('users');
              }}
              className="surface-elevated card-interactive rounded-xl p-5 text-start cursor-pointer"
            >
              <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-slate-500">
                End Users (Employees)
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="font-display text-2xl font-bold text-[#0B1120] tabular-nums">
                  {endUsersCount}
                </span>
                <Users className="w-4 h-4 text-emerald-700" />
              </div>
              <div className="text-xs text-slate-500 mt-1.5">
                Unlimited free self-service portal accounts
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('sla')}
              className="surface-elevated card-interactive rounded-xl p-5 text-start cursor-pointer"
            >
              <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-slate-500">
                Active SLA Risks
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span
                  className={`font-display text-2xl font-bold tabular-nums ${
                    atRiskOrBreachedCount > 0 ? 'text-amber-700' : 'text-[#0B1120]'
                  }`}
                >
                  {atRiskOrBreachedCount}
                </span>
                <Activity className="w-4 h-4 text-amber-600" />
              </div>
              <div className="text-xs text-slate-500 mt-1.5">
                {tickets.length} total tickets · {pendingChangesCount} CAB pending
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('billing')}
              className="surface-elevated card-interactive rounded-xl p-5 text-start cursor-pointer"
            >
              <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-slate-500">
                Monthly Ticket Quota
              </div>
              <div className="mt-2 flex items-baseline justify-between">
                <span className="font-display text-2xl font-bold text-[#0B1120] tabular-nums">
                  {subscription.monthlyTicketsUsed}
                  <span className="text-sm font-mono font-normal text-slate-400">
                    {' '}
                    / {activePlan?.maxMonthlyTickets ?? 2000}
                  </span>
                </span>
                <CreditCard className="w-4 h-4 text-blue-700" />
              </div>
              <div className="text-xs text-slate-500 mt-1.5">
                {subscription.whopMode === 'live' ? 'Whop Live Billing' : 'Sandbox Allowance'}
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Admin Module Shortcuts */}
            <div className="lg:col-span-5 surface-elevated rounded-xl overflow-hidden bg-white">
              <div className="ops-panel-header">
                <h2 className="font-display text-sm font-bold text-[#0B1120] inline-flex items-center gap-2">
                  <Settings className="w-4 h-4 text-blue-700" />
                  <span>Administration Consoles</span>
                </h2>
              </div>
              <div className="divide-y divide-slate-100">
                {[
                  {
                    title: 'Users, End Users & Role Assignments',
                    desc: 'Create End User portals, promote staff, and manage seat licenses.',
                    action: () => setTab('users'),
                    icon: Users,
                  },
                  {
                    title: '11-Role RBAC Permission Matrix',
                    desc: 'Configure page-level view, create, edit, and approve gates.',
                    action: () => onNavigateTab('governance'),
                    icon: ShieldCheck,
                  },
                  {
                    title: 'Automation Rules & Routing Macros',
                    desc: 'Auto-assign incoming tickets by keyword, category, and queue.',
                    action: () => onNavigateTab('automation'),
                    icon: Workflow,
                  },
                  {
                    title: 'SLA Policies & Business Calendars',
                    desc: 'Edit P1–P4 targets, holidays, and UTC escalation sweeps.',
                    action: () => onNavigateTab('sla'),
                    icon: Activity,
                  },
                  {
                    title: 'Subscription & Whop Seat Billing',
                    desc: 'Upgrade tenant tier or manage Whop customer billing portal.',
                    action: () => onNavigateTab('billing'),
                    icon: CreditCard,
                  },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.title}
                      type="button"
                      onClick={item.action}
                      className="w-full px-5 py-3.5 text-start hover:bg-slate-50 transition-colors flex items-center justify-between gap-4 cursor-pointer"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200/80 flex items-center justify-center shrink-0 mt-0.5">
                          <Icon className="w-4 h-4 text-blue-700" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-[#0B1120]">{item.title}</div>
                          <div className="text-[11px] text-slate-500 mt-0.5">{item.desc}</div>
                        </div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-slate-400 shrink-0" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Tenant Audit Events */}
            <div className="lg:col-span-7 surface-elevated rounded-xl overflow-hidden bg-white">
              <div className="ops-panel-header">
                <h2 className="font-display text-sm font-bold text-[#0B1120] inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-700" />
                  <span>Recent Administrative &amp; Security Audit Log</span>
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateTab('governance')}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  Full Ledger
                </button>
              </div>
              <div className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                {auditLog.slice(0, 10).map((entry) => (
                  <div
                    key={entry.id}
                    className="px-5 py-3 flex items-start justify-between gap-4 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono font-semibold text-[#0B1120]">
                          {entry.action}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">{entry.module}</span>
                        <span className="text-slate-400">·</span>
                        <span className="font-mono text-[11px] text-blue-700">
                          {entry.entityId}
                        </span>
                      </div>
                      <div className="text-slate-600 mt-0.5">{entry.summary}</div>
                    </div>
                    <div className="text-end shrink-0">
                      <div className="font-medium text-slate-700">{entry.actorName}</div>
                      <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                        {formatRelativeTime(entry.timestamp)}
                      </div>
                    </div>
                  </div>
                ))}
                {auditLog.length === 0 && (
                  <div className="p-8 text-center text-xs text-slate-500">
                    No administrative events recorded yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: USERS, END USERS & INVITATIONS */}
      {tab === 'users' && (
        <div className="space-y-6">
          {/* Provision New User / End User Drawer */}
          {provisionOpen && canAdmin && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!provName.trim() || !provEmail.trim()) return;
                setProvBusy(true);
                try {
                  await onProvisionUser({
                    name: provName.trim(),
                    email: provEmail.trim(),
                    password: provPassword.trim() || undefined,
                    roleId: provRole,
                    team: provTeam.trim() || 'End Users',
                    department: provDept.trim() || 'Operations',
                    location: provLoc.trim() || 'HQ',
                    jobTitle: provTitle.trim() || undefined,
                  });
                  setProvName('');
                  setProvEmail('');
                  setProvPassword('');
                  setProvTitle('');
                  setProvisionOpen(false);
                } finally {
                  setProvBusy(false);
                }
              }}
              className="surface-elevated rounded-xl overflow-hidden bg-white"
            >
              <div className="ops-panel-header">
                <div>
                  <div className="ops-eyebrow">Direct Account Provisioning</div>
                  <h2 className="font-display text-sm font-bold text-[#0B1120]">
                    Create End User or Staff Member
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setProvisionOpen(false)}
                  className="p-1 text-slate-400 hover:text-[#0B1120] cursor-pointer"
                  aria-label="Close provisioning form"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Full Name
                  </label>
                  <input
                    type="text"
                    required
                    value={provName}
                    onChange={(e) => setProvName(e.target.value)}
                    placeholder="Jordan Taylor"
                    className="ops-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Work Email
                  </label>
                  <input
                    type="email"
                    required
                    value={provEmail}
                    onChange={(e) => setProvEmail(e.target.value)}
                    placeholder="jordan@company.com"
                    className="ops-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Account Type &amp; Role
                  </label>
                  <select
                    value={provRole}
                    onChange={(e) => setProvRole(e.target.value as RoleId)}
                    className="ops-select"
                  >
                    <option value="employee">End User (Employee Portal — Free)</option>
                    {ENTERPRISE_ROLES.filter((r) => r.id !== 'employee').map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label} (Licensed Seat)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Initial Password (Optional · 8+ chars)
                  </label>
                  <input
                    type="password"
                    minLength={8}
                    value={provPassword}
                    onChange={(e) => setProvPassword(e.target.value)}
                    placeholder="Set login password or leave blank"
                    className="ops-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Team</label>
                  <select
                    value={provTeam}
                    onChange={(e) => setProvTeam(e.target.value)}
                    className="ops-select"
                  >
                    <option value="End Users">End Users</option>
                    {teams.map((tm) => (
                      <option key={tm} value={tm}>
                        {tm}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Department
                  </label>
                  <input
                    type="text"
                    value={provDept}
                    onChange={(e) => setProvDept(e.target.value)}
                    placeholder="Operations"
                    className="ops-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Site / Location
                  </label>
                  <input
                    type="text"
                    value={provLoc}
                    onChange={(e) => setProvLoc(e.target.value)}
                    placeholder="HQ"
                    className="ops-input"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Job Title
                  </label>
                  <input
                    type="text"
                    value={provTitle}
                    onChange={(e) => setProvTitle(e.target.value)}
                    placeholder="Product Analyst"
                    className="ops-input"
                  />
                </div>
              </div>
              <div className="px-5 py-3.5 bg-slate-50/80 border-t border-slate-200/80 flex items-center justify-between gap-4">
                <div className="text-xs text-slate-500">
                  End Users receive immediate access to the Self-Service Portal without consuming a paid agent seat.
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setProvisionOpen(false)}
                    className="ops-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={provBusy} className="ops-btn-primary">
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>{provBusy ? 'Provisioning...' : 'Create User Account'}</span>
                  </button>
                </div>
              </div>
            </form>
          )}

          {/* Directory Table */}
          <div className="surface-elevated rounded-xl overflow-hidden bg-white">
            <div className="ops-panel-header flex-col sm:flex-row sm:items-center gap-3">
              <div className="flex items-center gap-3 flex-wrap">
                <h2 className="font-display text-sm font-bold text-[#0B1120] inline-flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-700" />
                  <span>Workspace Members &amp; End Users</span>
                </h2>
                <div className="ops-segmented">
                  {(
                    [
                      {id: 'all', label: `All (${agents.length})`},
                      {id: 'end_users', label: `End Users (${endUsersCount})`},
                      {id: 'staff', label: `IT Staff (${agents.length - endUsersCount})`},
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setUserGroupFilter(f.id)}
                      className={`ops-segmented-btn ${
                        userGroupFilter === f.id ? 'ops-segmented-btn-active' : ''
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Filter name, email, role..."
                  className="ops-input !ps-8"
                />
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="ops-table-head">
                    <th className="py-2.5 px-4 text-start">Member</th>
                    <th className="py-2.5 px-4 text-start">Access Type</th>
                    <th className="py-2.5 px-4 text-start">Team &amp; Dept</th>
                    <th className="py-2.5 px-4 text-start">Seat License</th>
                    <th className="py-2.5 px-4 text-end">Enterprise Role</th>
                    {canAdmin && <th className="py-2.5 px-4 text-end">Remove</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredAgents.map((ag) => {
                    const normalized = normalizeEnterpriseRole(ag.roleId);
                    const isEndUser = normalized === 'employee';
                    const isSelf = ag.email.toLowerCase() === activeAgent.email.toLowerCase();
                    return (
                      <tr key={ag.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <AgentAvatar name={ag.name} src={ag.avatar} size="sm" />
                            <div className="min-w-0">
                              <div className="font-semibold text-[#0B1120] truncate">
                                {ag.name}{' '}
                                {isSelf && (
                                  <span className="font-mono text-[10px] text-blue-700">(You)</span>
                                )}
                              </div>
                              <div className="font-mono text-[11px] text-slate-500 truncate">
                                {ag.email}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`font-medium ${
                              isEndUser ? 'text-emerald-700' : 'text-blue-700'
                            }`}
                          >
                            {isEndUser ? 'End User Portal' : 'IT Operations'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-600">
                          <div>{ag.team}</div>
                          {ag.department && (
                            <div className="text-[11px] text-slate-400">{ag.department}</div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          {isEndUser || normalized === 'auditor' ? (
                            <span className="text-slate-500 font-mono text-[11px]">
                              Free Portal Account
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={!canAdmin || isSelf}
                              onClick={() => onToggleSeat(ag.id, !ag.activeSeat)}
                              className={`text-[11px] font-semibold px-2.5 py-1 rounded border transition-colors cursor-pointer disabled:opacity-50 ${
                                ag.activeSeat
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
                              }`}
                            >
                              {ag.activeSeat ? 'Active Seat' : 'Inactive Seat'}
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-4 text-end">
                          <select
                            disabled={!canAdmin || isSelf}
                            value={normalized}
                            onChange={(e) => onUpdateMemberRole(ag.id, e.target.value as RoleId)}
                            className="ops-select !w-auto"
                          >
                            {ENTERPRISE_ROLES.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.label}
                              </option>
                            ))}
                          </select>
                        </td>
                        {canAdmin && (
                          <td className="py-3 px-4 text-end">
                            <button
                              type="button"
                              disabled={isSelf}
                              onClick={() => onDeleteMember(ag.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                              aria-label={`Remove ${ag.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  {filteredAgents.length === 0 && (
                    <tr>
                      <td
                        colSpan={canAdmin ? 6 : 5}
                        className="py-8 text-center text-xs text-slate-500"
                      >
                        No users match your current filter.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Invite Links Generator & Active Invites */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {canAdmin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setInvBusy(true);
                  try {
                    await onCreateInvitation({
                      roleId: invRole,
                      team: invTeam,
                      invitedEmail: invEmail.trim() || undefined,
                    });
                    setInvEmail('');
                  } finally {
                    setInvBusy(false);
                  }
                }}
                className="lg:col-span-5 surface-elevated rounded-xl p-5 space-y-3 bg-white"
              >
                <h3 className="font-display text-sm font-bold text-[#0B1120] inline-flex items-center gap-2">
                  <Link2 className="w-4 h-4 text-blue-700" />
                  <span>Generate End User / Staff Invite Link</span>
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Role</label>
                    <select
                      value={invRole}
                      onChange={(e) => setInvRole(e.target.value as RoleId)}
                      className="ops-select"
                    >
                      <option value="employee">End User (Employee Portal)</option>
                      {ENTERPRISE_ROLES.filter((r) => r.id !== 'employee').map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Team</label>
                    <select
                      value={invTeam}
                      onChange={(e) => setInvTeam(e.target.value)}
                      className="ops-select"
                    >
                      <option value="End Users">End Users</option>
                      {teams.map((tm) => (
                        <option key={tm} value={tm}>
                          {tm}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Recipient Email Hint (Optional)
                  </label>
                  <input
                    type="email"
                    value={invEmail}
                    onChange={(e) => setInvEmail(e.target.value)}
                    placeholder="employee@company.com"
                    className="ops-input"
                  />
                </div>
                <button type="submit" disabled={invBusy} className="ops-btn-dark w-full">
                  <Plus className="w-3.5 h-3.5" />
                  <span>{invBusy ? 'Generating...' : 'Create Invitation Link'}</span>
                </button>
              </form>
            )}

            <div
              className={`${
                canAdmin ? 'lg:col-span-7' : 'lg:col-span-12'
              } surface-elevated rounded-xl overflow-hidden bg-white`}
            >
              <div className="ops-panel-header">
                <h3 className="font-display text-sm font-bold text-[#0B1120]">
                  Issued Invitations ({invitations.length})
                </h3>
              </div>
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto text-xs">
                {invitations.map((inv) => (
                  <div key={inv.id} className="px-5 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 font-semibold text-[#0B1120]">
                        <span className="font-mono">{inv.id}</span>
                        <span className="text-slate-400">·</span>
                        <span>{inv.roleId === 'employee' ? 'End User' : inv.roleId}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">{inv.team}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {inv.acceptedAt
                          ? `Accepted by ${inv.acceptedBy || 'User'}`
                          : inv.invitedEmail
                            ? `For ${inv.invitedEmail} · Pending acceptance`
                            : 'Open single-use onboarding link · Pending'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {!inv.acceptedAt && (
                        <button
                          type="button"
                          onClick={() => copyInviteLink(inv)}
                          className="ops-btn-secondary !py-1 !px-2.5 !text-[11px]"
                        >
                          {copiedId === inv.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-700" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3 h-3" />
                              <span>Copy URL</span>
                            </>
                          )}
                        </button>
                      )}
                      {canAdmin && (
                        <button
                          type="button"
                          onClick={() => onRevokeInvitation(inv.id)}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          aria-label={`Revoke invitation ${inv.id}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
                {invitations.length === 0 && (
                  <div className="p-6 text-center text-xs text-slate-500">
                    No onboarding invitations issued yet.
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: DIRECTORY STRUCTURE */}
      {tab === 'directory' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          {/* Departments */}
          <div className="surface-elevated rounded-xl p-5 space-y-3 bg-white">
            <h3 className="font-display text-sm font-bold text-[#0B1120] inline-flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-700" />
              <span>Departments ({departments.length})</span>
            </h3>
            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto text-xs">
              {departments.map((d) => (
                <div key={d.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0B1120] truncate">{d.name}</div>
                    <div className="text-slate-500 truncate">
                      Lead: {d.managerName} · CC {d.costCenter} · {d.location}
                    </div>
                  </div>
                  {canAdmin && (
                    <button
                      type="button"
                      onClick={() => onDeleteDepartment(d.id)}
                      className="p-1 text-slate-400 hover:text-red-600 shrink-0 cursor-pointer"
                      aria-label={`Remove ${d.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {canAdmin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!deptName.trim()) return;
                  await onCreateDepartment({
                    name: deptName.trim(),
                    managerName: deptManager.trim() || 'IT Director',
                    costCenter: deptCost.trim() || 'CC-100',
                    location: deptLoc.trim() || 'HQ',
                  });
                  setDeptName('');
                  setDeptManager('');
                  setDeptCost('');
                  setDeptLoc('');
                }}
                className="pt-3 border-t border-slate-100 space-y-2"
              >
                <input
                  type="text"
                  required
                  value={deptName}
                  onChange={(e) => setDeptName(e.target.value)}
                  placeholder="Department name"
                  className="ops-input"
                />
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    value={deptManager}
                    onChange={(e) => setDeptManager(e.target.value)}
                    placeholder="Manager"
                    className="ops-input"
                  />
                  <input
                    type="text"
                    value={deptCost}
                    onChange={(e) => setDeptCost(e.target.value)}
                    placeholder="Cost Ctr"
                    className="ops-input"
                  />
                  <input
                    type="text"
                    value={deptLoc}
                    onChange={(e) => setDeptLoc(e.target.value)}
                    placeholder="Site"
                    className="ops-input"
                  />
                </div>
                <button type="submit" className="ops-btn-dark w-full">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Department</span>
                </button>
              </form>
            )}
          </div>

          {/* Locations */}
          <div className="surface-elevated rounded-xl p-5 space-y-3 bg-white">
            <h3 className="font-display text-sm font-bold text-[#0B1120] inline-flex items-center gap-2">
              <MapPin className="w-4 h-4 text-blue-700" />
              <span>Locations ({locations.length})</span>
            </h3>
            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto text-xs">
              {locations.map((loc) => (
                <div key={loc.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0B1120] truncate">{loc.name}</div>
                    <div className="text-slate-500 font-mono truncate">
                      {loc.city}, {loc.country} · {loc.timezone}
                    </div>
                  </div>
                  {canAdmin && (
                    <button
                      type="button"
                      onClick={() => onDeleteLocation(loc.id)}
                      className="p-1 text-slate-400 hover:text-red-600 shrink-0 cursor-pointer"
                      aria-label={`Remove ${loc.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {canAdmin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!locName.trim()) return;
                  await onCreateLocation({
                    name: locName.trim(),
                    city: locCity.trim() || 'London',
                    country: locCountry.trim() || 'UK',
                    timezone: locTz.trim() || 'UTC',
                  });
                  setLocName('');
                  setLocCity('');
                  setLocCountry('');
                }}
                className="pt-3 border-t border-slate-100 space-y-2"
              >
                <input
                  type="text"
                  required
                  value={locName}
                  onChange={(e) => setLocName(e.target.value)}
                  placeholder="Site / Office name"
                  className="ops-input"
                />
                <div className="grid grid-cols-3 gap-1.5">
                  <input
                    type="text"
                    value={locCity}
                    onChange={(e) => setLocCity(e.target.value)}
                    placeholder="City"
                    className="ops-input"
                  />
                  <input
                    type="text"
                    value={locCountry}
                    onChange={(e) => setLocCountry(e.target.value)}
                    placeholder="Country"
                    className="ops-input"
                  />
                  <input
                    type="text"
                    value={locTz}
                    onChange={(e) => setLocTz(e.target.value)}
                    placeholder="Timezone"
                    className="ops-input"
                  />
                </div>
                <button type="submit" className="ops-btn-dark w-full">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Location</span>
                </button>
              </form>
            )}
          </div>

          {/* Support Groups */}
          <div className="surface-elevated rounded-xl p-5 space-y-3 bg-white">
            <h3 className="font-display text-sm font-bold text-[#0B1120] inline-flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-700" />
              <span>Support Groups ({supportGroups.length})</span>
            </h3>
            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto text-xs">
              {supportGroups.map((g) => (
                <div key={g.id} className="py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0B1120] truncate">{g.name}</div>
                    <div className="text-slate-500 truncate">
                      Lead: {g.leadName} · {g.email}
                    </div>
                  </div>
                  {canAdmin && (
                    <button
                      type="button"
                      onClick={() => onDeleteSupportGroup(g.id)}
                      className="p-1 text-slate-400 hover:text-red-600 shrink-0 cursor-pointer"
                      aria-label={`Remove ${g.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
            {canAdmin && (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!grpName.trim()) return;
                  await onCreateSupportGroup({
                    name: grpName.trim(),
                    leadName: grpLead.trim() || 'Team Lead',
                    email: grpEmail.trim() || 'support-group@company.internal',
                    memberIds: [],
                  });
                  setGrpName('');
                  setGrpLead('');
                  setGrpEmail('');
                }}
                className="pt-3 border-t border-slate-100 space-y-2"
              >
                <input
                  type="text"
                  required
                  value={grpName}
                  onChange={(e) => setGrpName(e.target.value)}
                  placeholder="Group name"
                  className="ops-input"
                />
                <div className="grid grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={grpLead}
                    onChange={(e) => setGrpLead(e.target.value)}
                    placeholder="Lead name"
                    className="ops-input"
                  />
                  <input
                    type="email"
                    value={grpEmail}
                    onChange={(e) => setGrpEmail(e.target.value)}
                    placeholder="Group alias"
                    className="ops-input"
                  />
                </div>
                <button type="submit" className="ops-btn-dark w-full">
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Support Group</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: VENDORS */}
      {tab === 'vendors' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 surface-elevated rounded-xl overflow-hidden bg-white">
            <div className="ops-panel-header">
              <h2 className="font-display text-sm font-bold text-[#0B1120] inline-flex items-center gap-2">
                <Truck className="w-4 h-4 text-blue-700" />
                <span>Hardware &amp; SaaS Vendors</span>
              </h2>
            </div>
            <div className="divide-y divide-slate-100 text-xs">
              {vendors.map((v) => (
                <div key={v.id} className="px-5 py-3 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-bold text-[#0B1120]">{v.name}</div>
                    <div className="text-slate-500 font-mono">
                      {v.contactEmail} · {v.supportPhone}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-end font-mono text-slate-600">
                      <div>{v.contractNumber || 'MSA'}</div>
                      {v.contractRenewalDate && (
                        <div className="text-[11px] text-slate-400">
                          Renews {v.contractRenewalDate}
                        </div>
                      )}
                    </div>
                    {canAdmin && (
                      <button
                        type="button"
                        onClick={() => onDeleteVendor(v.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label={`Remove ${v.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {canAdmin && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!vndName.trim()) return;
                await onCreateVendor({
                  name: vndName.trim(),
                  contactEmail: vndEmail.trim() || 'support@vendor.com',
                  supportPhone: vndPhone.trim() || '+1-800-555-0199',
                  contractNumber: vndContract.trim() || undefined,
                });
                setVndName('');
                setVndEmail('');
                setVndPhone('');
                setVndContract('');
              }}
              className="surface-elevated rounded-xl p-5 space-y-3 bg-white"
            >
              <h3 className="font-display text-sm font-bold text-[#0B1120]">Register Vendor</h3>
              <input
                type="text"
                required
                value={vndName}
                onChange={(e) => setVndName(e.target.value)}
                placeholder="Vendor name"
                className="ops-input"
              />
              <input
                type="email"
                value={vndEmail}
                onChange={(e) => setVndEmail(e.target.value)}
                placeholder="Support email"
                className="ops-input"
              />
              <input
                type="text"
                value={vndPhone}
                onChange={(e) => setVndPhone(e.target.value)}
                placeholder="Support phone"
                className="ops-input"
              />
              <input
                type="text"
                value={vndContract}
                onChange={(e) => setVndContract(e.target.value)}
                placeholder="Contract #"
                className="ops-input"
              />
              <button type="submit" className="ops-btn-primary w-full">
                Save Vendor
              </button>
            </form>
          )}
        </div>
      )}

      {/* TAB 5: TENANT & SECURITY SETTINGS */}
      {tab === 'org' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setOrgSaving(true);
              try {
                await onUpdateOrg({
                  name: orgName.trim(),
                  timezone: orgTz,
                  defaultLanguage: orgLang,
                });
                setLang(orgLang);
              } finally {
                setOrgSaving(false);
              }
            }}
            className="lg:col-span-7 surface-elevated rounded-xl p-6 space-y-4 bg-white"
          >
            <h2 className="font-display text-base font-bold text-[#0B1120] inline-flex items-center gap-2">
              <Building2 className="w-4 h-4 text-blue-700" />
              <span>Organization Defaults &amp; Language</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Organization Name
                </label>
                <input
                  type="text"
                  disabled={!canAdmin}
                  value={orgName}
                  onChange={(e) => setOrgName(e.target.value)}
                  className="ops-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Primary Timezone
                </label>
                <select
                  disabled={!canAdmin}
                  value={orgTz}
                  onChange={(e) => setOrgTz(e.target.value)}
                  className="ops-select"
                >
                  <option value="UTC">UTC</option>
                  <option value="America/New_York">America/New_York</option>
                  <option value="Europe/London">Europe/London</option>
                  <option value="Asia/Riyadh">Asia/Riyadh</option>
                  <option value="Asia/Dubai">Asia/Dubai</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Language
                </label>
                <select
                  disabled={!canAdmin}
                  value={orgLang}
                  onChange={(e) => setOrgLang(e.target.value as 'en' | 'ar')}
                  className="ops-select"
                >
                  <option value="en">English (LTR)</option>
                  <option value="ar">العربية (RTL)</option>
                </select>
              </div>
            </div>
            {canAdmin && (
              <button type="submit" disabled={orgSaving} className="ops-btn-primary">
                <Globe className="w-3.5 h-3.5" />
                <span>{orgSaving ? 'Saving...' : 'Save Organization Defaults'}</span>
              </button>
            )}
          </form>

          <div className="lg:col-span-5 surface-elevated rounded-xl p-6 space-y-4 bg-white">
            <h2 className="font-display text-base font-bold text-[#0B1120] inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-700" />
              <span>Tenant Metadata &amp; Isolation</span>
            </h2>
            <dl className="space-y-2.5 text-xs">
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Organization ID</dt>
                <dd className="font-mono font-semibold text-[#0B1120]">{organization.id}</dd>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Workspace Slug</dt>
                <dd className="font-mono text-[#0B1120]">{organization.slug}</dd>
              </div>
              <div className="flex justify-between py-1.5 border-b border-slate-100">
                <dt className="text-slate-500">Subscription Tier</dt>
                <dd className="font-semibold text-blue-700 capitalize">{subscription.planId}</dd>
              </div>
              <div className="flex justify-between py-1.5">
                <dt className="text-slate-500">Data Isolation</dt>
                <dd className="font-medium text-emerald-700">Strict Per-Org Partition</dd>
              </div>
            </dl>
            <div className="pt-2 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('governance')}
                className="ops-btn-secondary"
              >
                Open RBAC Matrix
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('billing')}
                className="ops-btn-dark"
              >
                Manage Billing
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
