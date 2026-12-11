import {Building2, Check, Copy, Link2, Plus, UserPlus} from 'lucide-react';
import {useState} from 'react';
import {formatRelativeTime} from '../lib/opslyFormat';
import {ENTERPRISE_ROLES, roleDisplayLabel} from '../lib/rbac';
import type {
  Agent,
  OrganizationInvitation,
  OrganizationSummary,
  RoleId,
} from '../types/opsly';
import {AgentAvatar} from './AgentAvatar';

interface TeamOrgViewProps {
  organization: OrganizationSummary;
  teams: string[];
  categories: string[];
  agents: Agent[];
  invitations: OrganizationInvitation[];
  canCreate: boolean;
  canApproveInvites: boolean;
  onCreateTeam: (name: string) => Promise<void>;
  onCreateCategory: (name: string) => Promise<void>;
  onCreateInvitation: (payload: {
    roleId: RoleId;
    team: string;
    invitedEmail?: string;
  }) => Promise<OrganizationInvitation>;
  onOpenJoinToken: (token: string) => void;
}

export function TeamOrgView({
  organization,
  teams,
  categories,
  agents,
  invitations,
  canCreate,
  canApproveInvites,
  onCreateTeam,
  onCreateCategory,
  onCreateInvitation,
  onOpenJoinToken,
}: TeamOrgViewProps) {
  const [newTeam, setNewTeam] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [inviteRole, setInviteRole] = useState<RoleId>('service_desk_agent');
  const [inviteTeam, setInviteTeam] = useState(teams[0] || 'Core Triage');
  const [inviteEmail, setInviteEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleAddTeam(e: React.FormEvent) {
    e.preventDefault();
    if (!newTeam.trim() || !canCreate) return;
    await onCreateTeam(newTeam.trim());
    setNewTeam('');
  }

  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!newCategory.trim() || !canCreate) return;
    await onCreateCategory(newCategory.trim());
    setNewCategory('');
  }

  async function handleCreateInvite(e: React.FormEvent) {
    e.preventDefault();
    if (!canApproveInvites) return;
    setSubmitting(true);
    try {
      await onCreateInvitation({
        roleId: inviteRole,
        team: inviteTeam || teams[0] || 'Core Triage',
        invitedEmail: inviteEmail.trim() || undefined,
      });
      setInviteEmail('');
    } finally {
      setSubmitting(false);
    }
  }

  function buildInviteUrl(inv: OrganizationInvitation) {
    return `${window.location.origin}/?invite=${encodeURIComponent(inv.token)}&org=${encodeURIComponent(inv.orgId)}`;
  }

  async function copyInviteLink(inv: OrganizationInvitation) {
    const url = buildInviteUrl(inv);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Fallback ignored if clipboard blocked
    }
    setCopiedId(inv.id);
    setTimeout(() => setCopiedId((prev) => (prev === inv.id ? null : prev)), 2200);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Workspace · Routing &amp; Access</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            Teams, Categories &amp; Member Invitations
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Route tickets across internal teams and categories, and invite members across all 11 enterprise IT roles via link.
          </p>
        </div>

        <div className="px-3.5 py-2 surface-elevated rounded-lg text-xs text-slate-700 flex items-center gap-2 self-start sm:self-auto">
          <Building2 className="w-4 h-4 text-blue-700 shrink-0" />
          <span>
            Workspace: <strong className="font-semibold text-[#0B1120]">{organization.name}</strong>{' '}
            <span className="font-mono text-slate-400">({organization.id})</span>
          </span>
        </div>
      </div>

      {/* Single Workspace Isolation Notice */}
      <div className="surface-elevated rounded-xl px-4 py-3 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong className="text-[#0B1120]">Organization-scoped workspace:</strong> Tickets, members, teams,
          categories, and seeded reference lists stay strictly scoped to {organization.name}. No cross-client console is shared.
        </span>
        <span className="font-mono text-slate-500">
          {agents.length} members · {teams.length} teams · {categories.length} categories
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Teams & Categories Lists */}
        <div className="lg:col-span-5 space-y-5">
          <div className="surface-elevated rounded-xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0B1120]">Cross-Department Routing Teams</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Assign tickets to specialist teams within {organization.name}.
              </p>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200/90 rounded-lg overflow-hidden">
              {teams.map((t) => (
                <div key={t} className="px-3.5 py-2.5 text-xs font-medium text-[#0B1120] flex items-center justify-between bg-slate-50/40">
                  <span>{t}</span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    {agents.filter((a) => a.team === t).length} members
                  </span>
                </div>
              ))}
            </div>

            {canCreate && (
              <form onSubmit={handleAddTeam} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newTeam}
                  onChange={(e) => setNewTeam(e.target.value)}
                  placeholder="Add routing team (e.g., Security Ops)"
                  className="ops-input flex-1"
                />
                <button
                  type="submit"
                  disabled={!newTeam.trim()}
                  className="ops-btn-dark"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Team
                </button>
              </form>
            )}
          </div>

          <div className="surface-elevated rounded-xl p-5 space-y-4">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0B1120]">Ticket Categories</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Standardized triage categories for incoming employee requests.
              </p>
            </div>

            <div className="divide-y divide-slate-100 border border-slate-200/90 rounded-lg overflow-hidden">
              {categories.map((cat) => (
                <div key={cat} className="px-3.5 py-2.5 text-xs font-medium text-[#0B1120] bg-slate-50/40">
                  {cat}
                </div>
              ))}
            </div>

            {canCreate && (
              <form onSubmit={handleAddCategory} className="flex items-center gap-2">
                <input
                  type="text"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                  placeholder="Add category (e.g., HR Systems)"
                  className="ops-input flex-1"
                />
                <button
                  type="submit"
                  disabled={!newCategory.trim()}
                  className="ops-btn-dark"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Category
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Invitation Links & Members Directory */}
        <div className="lg:col-span-7 space-y-5">
          <div className="surface-elevated rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0B1120]">Invite Workspace Members</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Administrators can generate and copy an organization-scoped invitation link with a specific RBAC role.
                </p>
              </div>
              <UserPlus className="w-4 h-4 text-slate-400 shrink-0" />
            </div>

            {!canApproveInvites ? (
              <div className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600">
                Only workspace Administrators can generate invitation links.
              </div>
            ) : (
              <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Role</label>
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value as RoleId)}
                    className="ops-select"
                  >
                    {ENTERPRISE_ROLES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">Team</label>
                  <select
                    value={inviteTeam}
                    onChange={(e) => setInviteTeam(e.target.value)}
                    className="ops-select"
                  >
                    {teams.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Email (Optional)
                  </label>
                  <input
                    type="email"
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="teammate@org.com"
                    className="ops-input"
                  />
                </div>

                <div className="sm:col-span-3">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="ops-btn-primary w-full"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    {submitting ? 'Creating...' : 'Create Link'}
                  </button>
                </div>
              </form>
            )}

            <div className="overflow-x-auto border border-slate-200/90 rounded-lg">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="ops-table-head">
                    <th className="py-2 px-3 text-start">Invite</th>
                    <th className="py-2 px-3 text-start">Role &amp; Team</th>
                    <th className="py-2 px-3 text-start">Status</th>
                    <th className="py-2 px-3 text-end">Invitation Link</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {invitations.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-5 px-3 text-center text-slate-500">
                        No invitation links generated yet.
                      </td>
                    </tr>
                  ) : (
                    invitations.map((inv) => (
                      <tr key={inv.id}>
                        <td className="py-2.5 px-3 align-top">
                          <div className="font-mono font-medium text-slate-800">{inv.id}</div>
                          <div className="text-[11px] text-slate-500">
                            {inv.invitedEmail || 'Open invite link'} · {formatRelativeTime(inv.createdAt)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          <div className="font-medium text-slate-900">{roleDisplayLabel(inv.roleId)}</div>
                          <div className="text-[11px] text-slate-500">{inv.team}</div>
                        </td>
                        <td className="py-2.5 px-3 align-top">
                          {inv.acceptedAt ? (
                            <span className="text-emerald-700 font-medium">
                              Accepted by {inv.acceptedBy}
                            </span>
                          ) : (
                            <span className="text-amber-700 font-medium">Pending</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-end align-top">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => copyInviteLink(inv)}
                              className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              {copiedId === inv.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-700" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  Copy Link
                                </>
                              )}
                            </button>
                            {!inv.acceptedAt && (
                              <button
                                type="button"
                                onClick={() => onOpenJoinToken(inv.token)}
                                className="px-2.5 py-1 text-[11px] font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded hover:bg-blue-100 whitespace-nowrap cursor-pointer"
                              >
                                Test Join
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Organization Members */}
          <div className="surface-elevated rounded-xl overflow-hidden bg-white">
            <div className="ops-panel-header">
              <h2 className="font-display text-sm font-bold text-[#0B1120]">
                Organization Members ({agents.length})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="ops-table-head">
                    <th className="py-2 px-4 text-start">Member</th>
                    <th className="py-2 px-3 text-start">Role</th>
                    <th className="py-2 px-3 text-start">Team</th>
                    <th className="py-2 px-4 text-end">Seat Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {agents.map((ag) => (
                    <tr key={ag.id}>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-2.5">
                          <AgentAvatar name={ag.name} src={ag.avatar} size="xs" />
                          <div>
                            <div className="font-medium text-slate-900">{ag.name}</div>
                            <div className="text-[11px] text-slate-500">{ag.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-800">
                        {roleDisplayLabel(ag.roleId)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{ag.team}</td>
                      <td className="py-2.5 px-4 text-end font-mono">
                        {ag.activeSeat ? (
                          <span className="text-emerald-700">Active Seat</span>
                        ) : (
                          <span className="text-slate-500">No Seat</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
