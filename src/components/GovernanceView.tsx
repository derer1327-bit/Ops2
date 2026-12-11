import {Clock, Download, Lock, Search, ShieldCheck} from 'lucide-react';
import {useMemo, useState} from 'react';
import {downloadCsv} from '../lib/csvExport';
import {formatDuration, formatRelativeTime, priorityLabel} from '../lib/opslyFormat';
import {ENTERPRISE_ROLES, roleDisplayLabel} from '../lib/rbac';
import {isWithinWorkingHours} from '../lib/slaCalendar';
import type {
  AuditEntry,
  PageKey,
  PermissionAction,
  PermissionMatrix,
  RoleId,
  SlaPolicy,
} from '../types/opsly';

interface GovernanceViewProps {
  permissionMatrix: PermissionMatrix;
  slaPolicies: SlaPolicy[];
  auditLog: AuditEntry[];
  activeRoleId: RoleId;
  canEditSla: boolean;
  canAdminPermissions: boolean;
  onTogglePermission: (
    roleId: RoleId,
    pageKey: PageKey,
    action: PermissionAction,
    value: boolean,
  ) => Promise<void>;
  onUpdatePolicy: (
    id: string,
    updates: Partial<Pick<SlaPolicy, 'firstResponseMinutes' | 'resolutionMinutes' | 'workingHoursOnly'>>,
  ) => Promise<void>;
}

const PAGE_LABELS: Array<{key: PageKey; label: string}> = [
  {key: 'overview', label: 'Executive Dashboard'},
  {key: 'portal', label: 'Employee Self-Service Portal'},
  {key: 'tickets', label: 'Service Desk'},
  {key: 'incidents', label: 'Incident Management'},
  {key: 'catalog', label: 'Service Catalog'},
  {key: 'approvals', label: 'Approval Center'},
  {key: 'sla', label: 'SLA Management Engine'},
  {key: 'ai_assistant', label: 'IT Support AI Assistant'},
  {key: 'assets_cmdb', label: 'IT Asset Management'},
  {key: 'cmdb', label: 'CMDB Explorer'},
  {key: 'problems', label: 'Problem Management'},
  {key: 'changes', label: 'Change & CAB Management'},
  {key: 'kb', label: 'Knowledge Base'},
  {key: 'notifications', label: 'Notification Center'},
  {key: 'chat', label: 'Live Chat'},
  {key: 'inquiries', label: 'Inquiries'},
  {key: 'automation', label: 'Automation & Macros'},
  {key: 'reports', label: 'Reports & Analytics'},
  {key: 'team', label: 'Teams & Invitations'},
  {key: 'governance', label: 'Permissions & Audit'},
  {key: 'admin', label: 'System Administration'},
  {key: 'billing', label: 'Subscription & Billing'},
  {key: 'profile', label: 'User Profile & Preferences'},
];

const ROLES: Array<{id: RoleId; label: string}> = ENTERPRISE_ROLES.map((r) => ({
  id: r.id,
  label: r.label,
}));

export function GovernanceView({
  permissionMatrix,
  slaPolicies,
  auditLog,
  activeRoleId,
  canEditSla,
  canAdminPermissions,
  onTogglePermission,
  onUpdatePolicy,
}: GovernanceViewProps) {
  const [tab, setTab] = useState<'permissions' | 'sla' | 'audit'>('permissions');
  const [selectedRole, setSelectedRole] = useState<RoleId>('service_desk_agent');
  const [auditSearch, setAuditSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('All');

  const workingHoursActiveNow = isWithinWorkingHours(new Date());

  const auditModules = useMemo(() => {
    const mods = Array.from(new Set(auditLog.map((e) => e.module)));
    return ['All', ...mods];
  }, [auditLog]);

  const filteredAudit = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLog.filter((entry) => {
      if (moduleFilter !== 'All' && entry.module !== moduleFilter) return false;
      if (!q) return true;
      return (
        entry.entityId.toLowerCase().includes(q) ||
        entry.actorName.toLowerCase().includes(q) ||
        entry.summary.toLowerCase().includes(q) ||
        entry.action.toLowerCase().includes(q)
      );
    });
  }, [auditLog, moduleFilter, auditSearch]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Security · RBAC &amp; Audit Trail</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            Permissions, Working-Hours SLAs &amp; Audit Trail
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Enforce page-level access control, business-hours SLA clocks, and immutable change history.
          </p>
        </div>

        <div className="ops-segmented self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('permissions')}
            className={`ops-segmented-btn ${
              tab === 'permissions' ? 'ops-segmented-btn-active' : ''
            }`}
          >
            Permission Matrix
          </button>
          <button
            type="button"
            onClick={() => setTab('sla')}
            className={`ops-segmented-btn ${
              tab === 'sla' ? 'ops-segmented-btn-active' : ''
            }`}
          >
            Working-Hours SLAs
          </button>
          <button
            type="button"
            onClick={() => setTab('audit')}
            className={`ops-segmented-btn ${
              tab === 'audit' ? 'ops-segmented-btn-active' : ''
            }`}
          >
            Audit Trail ({auditLog.length})
          </button>
        </div>
      </div>

      {/* 1. PERMISSION MATRIX */}
      {tab === 'permissions' && (
        <div className="space-y-4">
          <div className="surface-elevated rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <ShieldCheck className="w-4 h-4 text-blue-700 shrink-0" />
              <span>
                Your active role is <strong className="font-semibold text-[#0B1120]">{roleDisplayLabel(activeRoleId)}</strong>.{' '}
                {canAdminPermissions
                  ? 'Toggle any cell below to update live access across all pages.'
                  : 'Read-only view for your current role.'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 whitespace-nowrap">Inspect Role:</span>
              <select
                value={selectedRole}
                onChange={(e) => setSelectedRole(e.target.value as RoleId)}
                className="ops-select !w-auto font-medium"
              >
                {ROLES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="surface-elevated rounded-xl overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="ops-table-head">
                    <th className="py-3 px-5 text-start">Workspace Page / Module</th>
                    <th className="py-3 px-4 text-center">View Page</th>
                    <th className="py-3 px-4 text-center">Create Records</th>
                    <th className="py-3 px-4 text-center">Edit / Triage</th>
                    <th className="py-3 px-4 text-center">Approve / Merge</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {PAGE_LABELS.map((page) => {
                    const perms = permissionMatrix[selectedRole]?.[page.key] || {
                      view: false,
                      create: false,
                      edit: false,
                      approve: false,
                    };
                    return (
                      <tr key={page.key} className="hover:bg-slate-50/60">
                        <td className="py-3 px-5 font-medium text-slate-900">{page.label}</td>
                        {(['view', 'create', 'edit', 'approve'] as PermissionAction[]).map((action) => {
                          const checked = Boolean(perms[action]);
                          const isLockedAdmin =
                            (selectedRole === 'super_admin' || selectedRole === 'admin') &&
                            page.key === 'governance' &&
                            (action === 'view' || action === 'approve');
                          return (
                            <td key={action} className="py-3 px-4 text-center">
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={!canAdminPermissions || isLockedAdmin}
                                onChange={(e) =>
                                  onTogglePermission(selectedRole, page.key, action, e.target.checked)
                                }
                                aria-label={`${selectedRole} ${page.label} ${action}`}
                                className="w-4 h-4 rounded border-slate-300 text-blue-700 cursor-pointer disabled:opacity-50"
                              />
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 2. WORKING-HOURS SLA CLOCKS */}
      {tab === 'sla' && (
        <div className="space-y-4">
          <div className="surface-elevated rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs text-slate-700">
              <Clock className="w-4 h-4 text-blue-700 shrink-0" />
              <span>
                Business Calendar: <strong className="font-mono text-[#0B1120]">Mon–Fri 08:00–18:00 UTC</strong> ·
                Current Clock State:{' '}
                <strong className={workingHoursActiveNow ? 'text-emerald-700' : 'text-amber-700'}>
                  {workingHoursActiveNow ? 'Active (Counting Working Minutes)' : 'Paused (Outside Business Hours)'}
                </strong>
              </span>
            </div>
            {!canEditSla && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <Lock className="w-3.5 h-3.5" /> Read-only for current role
              </span>
            )}
          </div>

          <div className="surface-elevated rounded-xl overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="ops-table-head">
                    <th className="py-2.5 px-4 text-start">Priority Tier</th>
                    <th className="py-2.5 px-4 text-start">First Response Target</th>
                    <th className="py-2.5 px-4 text-start">Resolution Target</th>
                    <th className="py-2.5 px-4 text-start">Calendar Schedule</th>
                    <th className="py-2.5 px-4 text-end">Clock Mode</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {slaPolicies.map((policy) => (
                    <tr key={policy.id}>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {priorityLabel(policy.priority)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={5}
                            step={5}
                            disabled={!canEditSla}
                            value={policy.firstResponseMinutes}
                            onChange={(e) =>
                              onUpdatePolicy(policy.id, {
                                firstResponseMinutes: Math.max(5, Number(e.target.value) || 15),
                              })
                            }
                            className="w-20 px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded-md disabled:opacity-60"
                          />
                          <span className="text-xs text-slate-500 font-mono tabular-nums">
                            ({formatDuration(policy.firstResponseMinutes)})
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            min={15}
                            step={15}
                            disabled={!canEditSla}
                            value={policy.resolutionMinutes}
                            onChange={(e) =>
                              onUpdatePolicy(policy.id, {
                                resolutionMinutes: Math.max(15, Number(e.target.value) || 60),
                              })
                            }
                            className="w-24 px-2 py-1 text-xs font-mono tabular-nums border border-slate-300 rounded-md disabled:opacity-60"
                          />
                          <span className="text-xs text-slate-500 font-mono tabular-nums">
                            ({formatDuration(policy.resolutionMinutes)})
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{policy.businessCalendar}</td>
                      <td className="py-3 px-4 text-end">
                        <button
                          type="button"
                          disabled={!canEditSla}
                          onClick={() =>
                            onUpdatePolicy(policy.id, {workingHoursOnly: !policy.workingHoursOnly})
                          }
                          className={`px-3 py-1 text-xs font-medium rounded-md border cursor-pointer disabled:opacity-50 ${
                            policy.workingHoursOnly
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300'
                          }`}
                        >
                          {policy.workingHoursOnly ? 'Working Hours' : '24/7 Continuous'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* 3. AUDIT TRAIL */}
      {tab === 'audit' && (
        <div className="space-y-4">
          <div className="surface-elevated rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="ops-segmented overflow-x-auto">
              {auditModules.map((mod) => (
                <button
                  key={mod}
                  type="button"
                  onClick={() => setModuleFilter(mod)}
                  className={`ops-segmented-btn ${
                    moduleFilter === mod ? 'ops-segmented-btn-active' : ''
                  }`}
                >
                  {mod}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <div className="relative md:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Search entity ID, actor, action..."
                  className="ops-input !ps-8"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'opslydesk-audit-trail.csv',
                    ['Audit ID', 'Timestamp', 'Actor', 'Role', 'Module', 'Entity ID', 'Action', 'Summary'],
                    filteredAudit.map((e) => [
                      e.id,
                      e.timestamp,
                      e.actorName,
                      e.actorRole,
                      e.module,
                      e.entityId,
                      e.action,
                      e.summary,
                    ]),
                  )
                }
                className="ops-btn-secondary"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
            </div>
          </div>

          <div className="surface-elevated rounded-xl overflow-hidden bg-white">
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="ops-table-head">
                    <th className="py-2.5 px-4 text-start whitespace-nowrap">Audit ID</th>
                    <th className="py-2.5 px-4 text-start whitespace-nowrap">Actor</th>
                    <th className="py-2.5 px-4 text-start whitespace-nowrap">Module / Entity</th>
                    <th className="py-2.5 px-4 text-start">Change Summary</th>
                    <th className="py-2.5 px-4 text-end whitespace-nowrap">Timestamp</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredAudit.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2.5 px-4 font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {entry.id}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <div className="text-xs font-medium text-slate-900">{entry.actorName}</div>
                        <div className="text-[11px] text-slate-500">{entry.actorRole}</div>
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap text-xs">
                        <span className="text-slate-600">{entry.module}</span>
                        <span className="mx-1.5 text-slate-300">/</span>
                        <span className="font-mono font-semibold text-slate-800">{entry.entityId}</span>
                      </td>
                      <td className="py-2.5 px-4 text-xs text-slate-700">
                        <div>{entry.summary}</div>
                        {(entry.beforeValue || entry.afterValue) && (
                          <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                            {entry.beforeValue ? `${entry.beforeValue} -> ` : ''}
                            {entry.afterValue}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-end font-mono text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatRelativeTime(entry.timestamp)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
