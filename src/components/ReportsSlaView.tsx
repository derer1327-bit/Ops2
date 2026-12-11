import {
  AlertTriangle,
  CalendarClock,
  Clock,
  Download,
  HardDrive,
  RefreshCw,
  ShieldAlert,
  Star,
  Users,
  Wrench,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {downloadCsv} from '../lib/csvExport';
import {computeSlaInfo} from '../lib/opslyFormat';
import {normalizeEnterpriseRole, roleDisplayLabel} from '../lib/rbac';
import {diffSlaMinutes} from '../lib/slaCalendar';
import type {
  Agent,
  AssetItem,
  AuditEntry,
  ChangeRecord,
  ProblemRecord,
  SlaPolicy,
  Ticket,
} from '../types/opsly';

interface ReportsSlaViewProps {
  orgName: string;
  tickets: Ticket[];
  agents: Agent[];
  changes: ChangeRecord[];
  problems?: ProblemRecord[];
  assets?: AssetItem[];
  slaPolicies: SlaPolicy[];
  auditLog: AuditEntry[];
  canEvaluateSla: boolean;
  onEvaluateSla: () => Promise<void>;
  onOpenTicket: (ticketId: string) => void;
}

type ReportTab = 'sla' | 'agents' | 'assets' | 'problems';
type DateRangeFilter = 'all' | '30d' | '7d';

export function ReportsSlaView({
  orgName,
  tickets,
  agents,
  changes,
  problems = [],
  assets = [],
  slaPolicies,
  auditLog,
  canEvaluateSla,
  onEvaluateSla,
  onOpenTicket,
}: ReportsSlaViewProps) {
  const [evaluating, setEvaluating] = useState(false);
  const [reportTab, setReportTab] = useState<ReportTab>('sla');
  const [dateRange, setDateRange] = useState<DateRangeFilter>('all');
  const [departmentFilter, setDepartmentFilter] = useState<string>('All');

  const departments = useMemo(() => {
    const set = new Set<string>();
    tickets.forEach((t) => t.department && set.add(t.department));
    assets.forEach((a) => a.department && set.add(a.department));
    return ['All', ...Array.from(set).sort()];
  }, [tickets, assets]);

  const filteredTickets = useMemo(() => {
    const cutoff =
      dateRange === '7d'
        ? Date.now() - 7 * 24 * 60 * 60 * 1000
        : dateRange === '30d'
          ? Date.now() - 30 * 24 * 60 * 60 * 1000
          : 0;
    return tickets.filter((t) => {
      if (departmentFilter !== 'All' && t.department !== departmentFilter) return false;
      if (cutoff && new Date(t.createdAt).getTime() < cutoff) return false;
      return true;
    });
  }, [tickets, dateRange, departmentFilter]);

  const filteredAssets = useMemo(
    () =>
      assets.filter((a) =>
        departmentFilter === 'All' ? true : a.department === departmentFilter,
      ),
    [assets, departmentFilter],
  );

  const slaRows = useMemo(() => {
    const now = new Date();
    return filteredTickets
      .filter((t) => t.status !== 'resolved' && t.status !== 'closed' && t.status !== 'cancelled')
      .map((t) => {
        const policy = slaPolicies.find((p) => p.priority === t.priority);
        const info = computeSlaInfo(t, policy);
        const minutesRemaining = diffSlaMinutes(
          now,
          new Date(t.slaDueAt),
          policy ? policy.workingHoursOnly : t.priority !== 'critical',
        );
        const assignee = agents.find((a) => a.id === t.assigneeId);
        return {ticket: t, info, minutesRemaining, assignee};
      })
      .sort((a, b) => a.minutesRemaining - b.minutesRemaining);
  }, [filteredTickets, slaPolicies, agents]);

  const csatTickets = useMemo(
    () => filteredTickets.filter((t) => Boolean(t.csat)),
    [filteredTickets],
  );

  const avgCsat = useMemo(() => {
    if (csatTickets.length === 0) return null;
    const sum = csatTickets.reduce((acc, t) => acc + (t.csat?.score || 0), 0);
    return (sum / csatTickets.length).toFixed(1);
  }, [csatTickets]);

  const resolvedCount = useMemo(
    () => filteredTickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length,
    [filteredTickets],
  );

  const breachedCount = useMemo(
    () => filteredTickets.filter((t) => t.slaFlag === 'breached').length,
    [filteredTickets],
  );

  const slaCompliancePct = useMemo(() => {
    if (filteredTickets.length === 0) return 100;
    const compliant = filteredTickets.filter((t) => t.slaFlag !== 'breached').length;
    return Math.round((compliant / filteredTickets.length) * 100);
  }, [filteredTickets]);

  const workloadRows = useMemo(() => {
    return agents
      .filter((a) => {
        const norm = normalizeEnterpriseRole(a.roleId);
        return norm !== 'employee' && norm !== 'auditor';
      })
      .map((agent) => {
        const assigned = filteredTickets.filter((t) => t.assigneeId === agent.id);
        const active = assigned.filter(
          (t) => t.status !== 'resolved' && t.status !== 'closed' && t.status !== 'cancelled',
        ).length;
        const resolved = assigned.filter((t) => t.status === 'resolved' || t.status === 'closed');
        const breached = assigned.filter((t) => t.slaFlag === 'breached').length;
        const avgResolutionHours =
          resolved.length > 0
            ? (
                resolved.reduce((sum, t) => {
                  const end = t.resolvedAt ? new Date(t.resolvedAt).getTime() : new Date(t.updatedAt).getTime();
                  const start = new Date(t.createdAt).getTime();
                  return sum + Math.max(0.1, (end - start) / (1000 * 60 * 60));
                }, 0) / resolved.length
              ).toFixed(1)
            : '—';
        const rated = assigned.filter((t) => Boolean(t.csat));
        const csatAvg =
          rated.length > 0
            ? (rated.reduce((s, t) => s + (t.csat?.score || 0), 0) / rated.length).toFixed(1)
            : '—';
        return {agent, active, resolved: resolved.length, breached, avgResolutionHours, csatAvg};
      });
  }, [agents, filteredTickets]);

  const assetBreakdown = useMemo(() => {
    const byType = new Map<string, number>();
    const byStatus = new Map<string, number>();
    const warrantyExpiring: AssetItem[] = [];
    const overdueReturns: AssetItem[] = [];
    const now = Date.now();

    for (const a of filteredAssets) {
      byType.set(a.type, (byType.get(a.type) || 0) + 1);
      byStatus.set(a.status, (byStatus.get(a.status) || 0) + 1);
      if (a.warrantyExpiry) {
        const diffDays = (Date.parse(a.warrantyExpiry) - now) / (1000 * 60 * 60 * 24);
        if (!Number.isNaN(diffDays) && diffDays <= 30) warrantyExpiring.push(a);
      }
      if (a.expectedReturnAt && a.status === 'Assigned') {
        const retTs = Date.parse(a.expectedReturnAt);
        if (!Number.isNaN(retTs) && retTs < now) overdueReturns.push(a);
      }
    }

    return {
      byType: Array.from(byType.entries()).sort((a, b) => b[1] - a[1]),
      byStatus: Array.from(byStatus.entries()).sort((a, b) => b[1] - a[1]),
      warrantyExpiring,
      overdueReturns,
    };
  }, [filteredAssets]);

  const upcomingChanges = useMemo(
    () =>
      changes.filter(
        (c) => c.status === 'approved' || c.status === 'scheduled' || c.status === 'pending_approval',
      ),
    [changes],
  );

  async function handleRunSlaEvaluation() {
    if (evaluating) return;
    setEvaluating(true);
    try {
      await onEvaluateSla();
    } finally {
      setEvaluating(false);
    }
  }

  const slug = orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-');

  function handleExportTicketsCsv() {
    downloadCsv(
      `${slug}-sla-tickets.csv`,
      ['ID', 'Ticket Number', 'Subject', 'Kind', 'Priority', 'Status', 'Department', 'Team', 'SLA Flag', 'CSAT', 'Created At'],
      filteredTickets.map((t) => [
        t.id,
        t.ticketNumber || t.id,
        t.subject,
        t.kind,
        t.priority,
        t.status,
        t.department,
        t.team,
        t.slaFlag,
        t.csat ? `${t.csat.score}/5` : '',
        t.createdAt,
      ]),
    );
  }

  function handleExportWorkloadCsv() {
    downloadCsv(
      `${slug}-agent-performance.csv`,
      ['Agent', 'Role', 'Team', 'Active Seat', 'Active Tickets', 'Resolved', 'SLA Breached', 'Avg Resolution Hours', 'Avg CSAT'],
      workloadRows.map((r) => [
        r.agent.name,
        roleDisplayLabel(r.agent.roleId),
        r.agent.team,
        r.agent.activeSeat ? 'Yes' : 'No',
        String(r.active),
        String(r.resolved),
        String(r.breached),
        String(r.avgResolutionHours),
        r.csatAvg,
      ]),
    );
  }

  function handleExportAssetsCsv() {
    downloadCsv(
      `${slug}-asset-inventory-report.csv`,
      ['ID', 'Asset Code', 'Name', 'Type', 'Serial', 'Lifecycle', 'Owner', 'Department', 'Location', 'Warranty Expiry', 'Expected Return'],
      filteredAssets.map((a) => [
        a.id,
        a.assetCode || a.id,
        a.name,
        a.type,
        a.serialOrTag,
        a.status,
        a.ownerName,
        a.department,
        a.location,
        a.warrantyExpiry || '',
        a.expectedReturnAt || '',
      ]),
    );
  }

  function handleExportAuditCsv() {
    downloadCsv(
      `${slug}-audit-log.csv`,
      ['ID', 'Timestamp', 'Actor', 'Role', 'Module', 'Entity ID', 'Action', 'Summary'],
      auditLog.map((e) => [
        e.id,
        e.timestamp,
        e.actorName,
        e.actorRole,
        e.module,
        e.entityId,
        e.action,
        e.summary,
      ]),
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Analytics · SLA &amp; Audits</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            Service Analytics, SLA &amp; Audit Reports
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            SLA compliance tracking, agent workload metrics, hardware warranty audits, problem root causes, and CSV exports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canEvaluateSla && (
            <button
              type="button"
              onClick={handleRunSlaEvaluation}
              disabled={evaluating}
              className="ops-btn-primary"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${evaluating ? 'animate-spin' : ''}`} />
              {evaluating ? 'Evaluating...' : 'Recalculate SLA Engine'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportTicketsCsv}
            className="ops-btn-secondary"
          >
            <Download className="w-3.5 h-3.5" />
            Tickets CSV
          </button>
          <button
            type="button"
            onClick={handleExportAuditCsv}
            className="ops-btn-secondary"
          >
            <Download className="w-3.5 h-3.5" />
            Audit CSV
          </button>
        </div>
      </div>

      {/* Filters + Sub-navigation */}
      <div className="surface-elevated rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="ops-segmented">
          <button
            type="button"
            onClick={() => setReportTab('sla')}
            className={`ops-segmented-btn ${
              reportTab === 'sla' ? 'ops-segmented-btn-active' : ''
            }`}
          >
            SLA &amp; CSAT
          </button>
          <button
            type="button"
            onClick={() => setReportTab('agents')}
            className={`ops-segmented-btn ${
              reportTab === 'agents' ? 'ops-segmented-btn-active' : ''
            }`}
          >
            Agent Performance ({workloadRows.length})
          </button>
          <button
            type="button"
            onClick={() => setReportTab('assets')}
            className={`ops-segmented-btn ${
              reportTab === 'assets' ? 'ops-segmented-btn-active' : ''
            }`}
          >
            Asset Inventory ({filteredAssets.length})
          </button>
          <button
            type="button"
            onClick={() => setReportTab('problems')}
            className={`ops-segmented-btn ${
              reportTab === 'problems' ? 'ops-segmented-btn-active' : ''
            }`}
          >
            Problems &amp; Changes ({problems.length + changes.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={dateRange}
            onChange={(e) => setDateRange(e.target.value as DateRangeFilter)}
            className="ops-select !w-auto"
          >
            <option value="all">All Time</option>
            <option value="30d">Last 30 Days</option>
            <option value="7d">Last 7 Days</option>
          </select>
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="ops-select !w-auto"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                {d === 'All' ? 'All Departments' : d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="surface-elevated rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80">
        <div className="p-6 bg-white">
          <div className="text-xs font-medium text-slate-500">SLA Compliance Rate</div>
          <div
            className={`mt-1.5 font-display text-3xl font-extrabold font-mono tabular-nums ${
              slaCompliancePct >= 90 ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {slaCompliancePct}%
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            {breachedCount} breached across {filteredTickets.length} tickets
          </div>
        </div>
        <div className="p-6 bg-white">
          <div className="text-xs font-medium text-slate-500">Active Tickets Monitored</div>
          <div className="mt-1.5 font-display text-3xl font-extrabold text-[#0B1120] font-mono tabular-nums">
            {slaRows.length}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">Excludes resolved &amp; closed</div>
        </div>
        <div className="p-6 bg-white">
          <div className="text-xs font-medium text-slate-500">Resolved / Closed</div>
          <div className="mt-1.5 font-display text-3xl font-extrabold text-[#0B1120] font-mono tabular-nums">
            {resolvedCount}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            Out of {filteredTickets.length} filtered tickets
          </div>
        </div>
        <div className="p-6 bg-white">
          <div className="text-xs font-medium text-slate-500">Customer Satisfaction (CSAT)</div>
          <div className="mt-1.5 font-display text-3xl font-extrabold text-[#0B1120] font-mono tabular-nums">
            {avgCsat ? `${avgCsat} / 5` : 'No ratings'}
          </div>
          <div className="text-xs text-slate-500 mt-1.5">
            {csatTickets.length} rated resolution{csatTickets.length === 1 ? '' : 's'}
          </div>
        </div>
      </div>

      {/* TAB 1: SLA & CSAT */}
      {reportTab === 'sla' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 surface-elevated rounded-xl overflow-hidden bg-white">
            <div className="ops-panel-header">
              <h2 className="text-sm font-bold text-[#0B1120] flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-700" />
                <span>Working-Hours SLA Queue</span>
              </h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">Sorted by urgency</span>
            </div>

            {slaRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 bg-white">
                All tickets in this scope are currently resolved or closed.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-xs">
                  <thead className="ops-table-head">
                    <tr>
                      <th className="py-2.5 px-4 text-start">Ticket</th>
                      <th className="py-2.5 px-3 text-start">Team</th>
                      <th className="py-2.5 px-3 text-start">Owner</th>
                      <th className="py-2.5 px-4 text-end">Business Window</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/80 bg-white">
                    {slaRows.map(({ticket, info, assignee}) => (
                      <tr
                        key={ticket.id}
                        onClick={() => onOpenTicket(ticket.id)}
                        className="hover:bg-slate-50/80 cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#0B1120] truncate max-w-[260px]">
                            <span className="font-mono text-slate-500 me-2">
                              {ticket.ticketNumber || ticket.id}
                            </span>
                            {ticket.subject}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            Priority: {ticket.priority} · Stored flag: {ticket.slaFlag}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-600">{ticket.team}</td>
                        <td className="py-3 px-3 text-slate-600">
                          {assignee ? assignee.name : 'Unassigned'}
                        </td>
                        <td className="py-3 px-4 text-end font-mono tabular-nums">
                          <span
                            className={
                              info.state === 'breached'
                                ? 'text-red-700 font-semibold'
                                : info.state === 'at_risk'
                                  ? 'text-amber-700 font-semibold'
                                  : info.state === 'paused'
                                    ? 'text-slate-600 font-semibold'
                                    : 'text-emerald-700'
                            }
                          >
                            {info.label} · {info.countdown}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 space-y-6">
            <div className="surface-elevated rounded-xl p-5 sm:p-6 space-y-3">
              <h2 className="text-sm font-bold text-[#0B1120] flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-blue-700" />
                <span>Planned Change Windows</span>
              </h2>
              {upcomingChanges.length === 0 ? (
                <div className="text-xs text-slate-500">No pending or scheduled changes.</div>
              ) : (
                <div className="divide-y divide-slate-200/80 text-xs">
                  {upcomingChanges.map((chg) => (
                    <div key={chg.id} className="py-2.5 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B1120] truncate">
                          {chg.id} · {chg.title}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 shrink-0">
                          {chg.risk} risk
                        </span>
                      </div>
                      <div className="text-slate-600">
                        Window: <span className="font-mono">{chg.scheduledWindow}</span> · Status: {chg.status}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="surface-elevated rounded-xl p-5 sm:p-6 space-y-3">
              <h2 className="text-sm font-bold text-[#0B1120] flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-600" />
                <span>Recent Ticket CSAT Feedback</span>
              </h2>
              {csatTickets.length === 0 ? (
                <div className="text-xs text-slate-500">
                  No resolved tickets have received CSAT ratings yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-200/80 text-xs">
                  {csatTickets.slice(0, 6).map((t) => (
                    <div key={t.id} className="py-2.5 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenTicket(t.id)}
                          className="font-semibold text-blue-700 hover:underline truncate cursor-pointer"
                        >
                          {t.ticketNumber || t.id} · {t.subject}
                        </button>
                        <span className="font-mono font-bold text-[#0B1120] shrink-0">
                          {t.csat?.score}/5
                        </span>
                      </div>
                      {t.csat?.note && <div className="text-slate-600 italic">"{t.csat.note}"</div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: AGENT PERFORMANCE */}
      {reportTab === 'agents' && (
        <div className="surface-elevated rounded-xl overflow-hidden bg-white">
          <div className="ops-panel-header">
            <h2 className="text-sm font-bold text-[#0B1120] flex items-center gap-2">
              <Users className="w-4 h-4 text-blue-700" />
              <span>Agent &amp; Technician Performance Report</span>
            </h2>
            <button
              type="button"
              onClick={handleExportWorkloadCsv}
              className="ops-btn-secondary"
            >
              <Download className="w-3.5 h-3.5" />
              Export Agent CSV
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="ops-table-head">
                <tr>
                  <th className="py-2.5 px-4 text-start">Specialist</th>
                  <th className="py-2.5 px-3 text-start">Role</th>
                  <th className="py-2.5 px-3 text-start">Team</th>
                  <th className="py-2.5 px-3 text-end">Active</th>
                  <th className="py-2.5 px-3 text-end">Resolved</th>
                  <th className="py-2.5 px-3 text-end">Breached</th>
                  <th className="py-2.5 px-3 text-end">Avg Res. (h)</th>
                  <th className="py-2.5 px-4 text-end">CSAT</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/80 bg-white">
                {workloadRows.map((row) => (
                  <tr key={row.agent.id} className="hover:bg-slate-50/60">
                    <td className="py-3 px-4 font-semibold text-[#0B1120]">{row.agent.name}</td>
                    <td className="py-3 px-3 text-slate-600">{roleDisplayLabel(row.agent.roleId)}</td>
                    <td className="py-3 px-3 text-slate-600">{row.agent.team}</td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-[#0B1120]">{row.active}</td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-emerald-700 font-semibold">
                      {row.resolved}
                    </td>
                    <td
                      className={`py-3 px-3 text-end font-mono tabular-nums ${
                        row.breached > 0 ? 'text-red-700 font-semibold' : 'text-slate-500'
                      }`}
                    >
                      {row.breached}
                    </td>
                    <td className="py-3 px-3 text-end font-mono tabular-nums text-slate-700">
                      {row.avgResolutionHours}
                    </td>
                    <td className="py-3 px-4 text-end font-mono tabular-nums text-slate-700">
                      {row.csatAvg}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: ASSET INVENTORY & WARRANTIES */}
      {reportTab === 'assets' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="surface-elevated rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#0B1120] flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-blue-700" />
                  <span>Inventory by Asset Type</span>
                </h2>
                <button
                  type="button"
                  onClick={handleExportAssetsCsv}
                  className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Asset CSV
                </button>
              </div>
              <div className="space-y-2 text-xs">
                {assetBreakdown.byType.map(([type, count]) => (
                  <div key={type} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-b-0">
                    <span className="font-medium text-slate-800">{type}</span>
                    <span className="font-mono font-bold text-[#0B1120] tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="surface-elevated rounded-xl p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#0B1120] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-amber-700" />
                <span>Lifecycle &amp; Compliance Exceptions</span>
              </h2>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-md">
                  <div className="text-amber-900 font-semibold">Expiring / Expired Warranties</div>
                  <div className="font-display text-2xl font-extrabold text-amber-800 font-mono mt-1">
                    {assetBreakdown.warrantyExpiring.length}
                  </div>
                </div>
                <div className="p-3 bg-red-50/70 border border-red-200 rounded-md">
                  <div className="text-red-900 font-semibold">Overdue Loaner Returns</div>
                  <div className="font-display text-2xl font-extrabold text-red-800 font-mono mt-1">
                    {assetBreakdown.overdueReturns.length}
                  </div>
                </div>
              </div>
              <div className="space-y-1.5 text-xs pt-1">
                {assetBreakdown.byStatus.map(([status, count]) => (
                  <div key={status} className="flex items-center justify-between text-slate-700">
                    <span>{status}</span>
                    <span className="font-mono font-semibold text-[#0B1120] tabular-nums">{count}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="surface-elevated rounded-xl overflow-hidden bg-white">
            <div className="ops-panel-header">
              <h2 className="text-sm font-bold text-[#0B1120]">Employee Asset Custody Register</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="ops-table-head">
                  <tr>
                    <th className="py-2.5 px-4 text-start">Code</th>
                    <th className="py-2.5 px-3 text-start">Asset</th>
                    <th className="py-2.5 px-3 text-start">Employee / Owner</th>
                    <th className="py-2.5 px-3 text-start">Department</th>
                    <th className="py-2.5 px-3 text-start">Warranty Expiry</th>
                    <th className="py-2.5 px-4 text-end">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredAssets.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#0B1120]">
                        {a.assetCode || a.id}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{a.name}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{a.serialOrTag}</div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{a.ownerName}</td>
                      <td className="py-2.5 px-3 text-slate-600">{a.department}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{a.warrantyExpiry || '—'}</td>
                      <td className="py-2.5 px-4 text-end font-medium text-[#0B1120]">{a.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PROBLEMS & CHANGES */}
      {reportTab === 'problems' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="surface-elevated rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#0B1120] flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700" />
              <span>Problem &amp; Known Error Summary ({problems.length})</span>
            </h2>
            {problems.length === 0 ? (
              <div className="text-xs text-slate-500">No problem records tracked yet.</div>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {problems.map((p) => (
                  <div key={p.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0B1120]">
                        <span className="font-mono text-slate-500 me-1.5">{p.id}</span>
                        {p.title}
                      </span>
                      <span className="font-mono text-[11px] text-amber-700">
                        {p.knownErrorId || p.status}
                      </span>
                    </div>
                    <div className="text-slate-600">
                      Linked incidents: {p.linkedTicketIds.length} · Corrective actions:{' '}
                      {(p.correctiveActions || []).filter((a) => a.completed).length}/
                      {(p.correctiveActions || []).length}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-elevated rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#0B1120] flex items-center gap-2">
              <Wrench className="w-4 h-4 text-blue-700" />
              <span>Change Delivery &amp; Risk Breakdown ({changes.length})</span>
            </h2>
            {changes.length === 0 ? (
              <div className="text-xs text-slate-500">No change requests recorded yet.</div>
            ) : (
              <div className="divide-y divide-slate-100 text-xs">
                {changes.map((c) => (
                  <div key={c.id} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0B1120]">
                        <span className="font-mono text-slate-500 me-1.5">{c.id}</span>
                        {c.title}
                      </span>
                      <span className="font-mono text-[11px] text-slate-600">
                        {c.changeType} · {c.risk}
                      </span>
                    </div>
                    <div className="text-slate-600">
                      Status: <strong className="text-[#0B1120]">{c.status}</strong> · Window: {c.scheduledWindow}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
