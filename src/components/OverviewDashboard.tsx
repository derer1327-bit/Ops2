import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  HardDrive,
  ShieldCheck,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {useI18n} from '../i18n/I18nContext';
import {
  computeSlaInfo,
  formatDuration,
  formatRelativeTime,
  kindLabel,
  priorityLabel,
  statusLabel,
} from '../lib/opslyFormat';
import type {
  Agent,
  AssetItem,
  AuditEntry,
  CatalogRequest,
  ChangeRecord,
  DailyTicketStat,
  PageKey,
  ProblemRecord,
  SlaPolicy,
  Ticket,
  UserInquiry,
} from '../types/opsly';
import {AgentAvatar} from './AgentAvatar';

interface OverviewDashboardProps {
  tickets: Ticket[];
  inquiries: UserInquiry[];
  problems: ProblemRecord[];
  changes: ChangeRecord[];
  assets?: AssetItem[];
  catalogRequests?: CatalogRequest[];
  agents: Agent[];
  activeAgent: Agent;
  slaPolicies: SlaPolicy[];
  dailyStats: DailyTicketStat[];
  auditLog: AuditEntry[];
  onSelectTicket: (ticketId: string) => void;
  onNavigateTab: (tab: PageKey) => void;
}

export function OverviewDashboard({
  tickets,
  inquiries,
  problems,
  changes,
  assets = [],
  catalogRequests = [],
  agents,
  activeAgent,
  slaPolicies,
  dailyStats,
  auditLog,
  onSelectTicket,
  onNavigateTab,
}: OverviewDashboardProps) {
  const {t} = useI18n();
  const [hoveredDay, setHoveredDay] = useState<DailyTicketStat | null>(null);

  const activeTickets = useMemo(
    () =>
      tickets.filter(
        (tk) => tk.status !== 'resolved' && tk.status !== 'closed' && tk.status !== 'cancelled',
      ),
    [tickets],
  );
  const openOnlyCount = tickets.filter((tk) => tk.status === 'open').length;
  const inProgressCount = tickets.filter((tk) => tk.status === 'in_progress').length;
  const waitingCount = tickets.filter((tk) => tk.status === 'waiting').length;

  const unassignedCount = activeTickets.filter((tk) => !tk.assigneeId).length;
  const assignedToYouCount = activeTickets.filter((tk) => tk.assigneeId === activeAgent.id).length;
  const criticalCount = activeTickets.filter((tk) => tk.priority === 'critical').length;

  const slaFlags = useMemo(() => {
    const counts = {on_track: 0, at_risk: 0, breached: 0, met: 0, paused: 0};
    for (const tk of tickets) {
      counts[tk.slaFlag] = (counts[tk.slaFlag] || 0) + 1;
    }
    return counts;
  }, [tickets]);

  const slaCompliancePct = useMemo(() => {
    if (tickets.length === 0) return 100;
    const nonBreached = tickets.length - slaFlags.breached;
    return Math.round((nonBreached / tickets.length) * 100);
  }, [tickets.length, slaFlags.breached]);

  const avgResolutionMinutes = useMemo(() => {
    const resolved = tickets.filter((tk) => tk.resolvedAt || tk.status === 'resolved' || tk.status === 'closed');
    if (resolved.length === 0) return 0;
    const total = resolved.reduce((sum, tk) => {
      const end = new Date(tk.resolvedAt || tk.closedAt || tk.updatedAt).getTime();
      const start = new Date(tk.createdAt).getTime();
      const mins = Math.max(15, Math.round((end - start) / 60000));
      return sum + mins;
    }, 0);
    return Math.round(total / resolved.length);
  }, [tickets]);

  const pendingInquiries = inquiries.filter((i) => i.triageState === 'new');
  const pendingChanges = changes.filter((c) => c.status === 'pending_approval');
  const pendingCatalogReqs = catalogRequests.filter((r) => r.status === 'submitted');
  const totalPendingApprovals = pendingChanges.length + pendingCatalogReqs.length;
  const openProblems = problems.filter((p) => p.status !== 'resolved');

  const priorityBreakdown = useMemo(
    () =>
      (['critical', 'high', 'medium', 'low'] as const).map((prio) => ({
        prio,
        label: priorityLabel(prio),
        count: tickets.filter((tk) => tk.priority === prio).length,
      })),
    [tickets],
  );

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const tk of tickets) {
      map.set(tk.category || 'General', (map.get(tk.category || 'General') || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({name, count}))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [tickets]);

  const departmentBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const tk of tickets) {
      map.set(tk.department || 'General', (map.get(tk.department || 'General') || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({name, count}))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
  }, [tickets]);

  const totalOpened7d = dailyStats.reduce((sum, d) => sum + d.opened, 0);
  const totalResolved7d = dailyStats.reduce((sum, d) => sum + d.resolved, 0);

  const urgentQueue = [...activeTickets]
    .sort((a, b) => new Date(a.slaDueAt).getTime() - new Date(b.slaDueAt).getTime())
    .slice(0, 6);

  const recentTicketActivity = useMemo(() => {
    const events: Array<{
      id: string;
      ticketId: string;
      actor: string;
      summary: string;
      timestamp: string;
      kind: 'comment' | 'audit';
    }> = [];

    for (const ticket of tickets) {
      for (const c of ticket.comments) {
        events.push({
          id: `c-${c.id}`,
          ticketId: ticket.id,
          actor: c.authorName,
          summary: `${ticket.ticketNumber || ticket.id}: ${c.body}`,
          timestamp: c.createdAt,
          kind: 'comment',
        });
      }
    }

    for (const entry of auditLog) {
      events.push({
        id: `a-${entry.id}`,
        ticketId: entry.entityId,
        actor: entry.actorName,
        summary: entry.summary,
        timestamp: entry.timestamp,
        kind: 'audit',
      });
    }

    return events
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 8);
  }, [tickets, auditLog]);

  const maxChartVal = Math.max(25, ...dailyStats.flatMap((d) => [d.opened, d.resolved]));
  const yTicks = [maxChartVal, Math.round(maxChartVal * 0.66), Math.round(maxChartVal * 0.33), 0];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Executive Operations · Live Telemetry</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            {t('page_overview')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Real-time operational telemetry across incidents, SLAs, IT assets, approvals, and team workload.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigateTab('approvals')}
            className="ops-btn-secondary"
          >
            {t('kpi_pending_approvals')} ({totalPendingApprovals})
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('tickets')}
            className="ops-btn-dark"
          >
            {t('page_tickets')}
          </button>
        </div>
      </div>

      {/* Primary Executive KPI Strip */}
      <div className="surface-elevated rounded-xl overflow-hidden grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-slate-200/80">
        <button
          type="button"
          onClick={() => onNavigateTab('tickets')}
          className="group p-6 text-start hover:bg-slate-50/90 transition-colors cursor-pointer bg-white"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t('kpi_total_tickets')} / {t('kpi_open_tickets')}</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0B1120] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-display text-3xl font-extrabold tracking-tight text-[#0B1120] font-mono tabular-nums">
              {tickets.length}
              <span className="text-lg text-blue-700 ms-2">/ {activeTickets.length}</span>
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {openOnlyCount} new · {inProgressCount} active
            </span>
          </div>
          <div className="mt-2.5 text-xs text-slate-600">
            {t('kpi_pending_tickets')}: <strong className="font-mono text-[#0B1120]">{waitingCount}</strong> · {unassignedCount} unassigned
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('sla')}
          className="group p-6 text-start hover:bg-slate-50/90 transition-colors cursor-pointer bg-white"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t('kpi_sla_compliance')}</span>
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span
              className={`font-display text-3xl font-extrabold tracking-tight font-mono tabular-nums ${
                slaCompliancePct >= 90 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              {slaCompliancePct}%
            </span>
            <span className="text-xs font-semibold text-red-700 font-mono tabular-nums">
              {slaFlags.breached} {t('kpi_sla_breaches')}
            </span>
          </div>
          <div className="mt-2.5 text-xs text-slate-600">
            {t('kpi_avg_resolution')}:{' '}
            <strong className="font-mono text-[#0B1120]">
              {avgResolutionMinutes > 0 ? formatDuration(avgResolutionMinutes) : '—'}
            </strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('tickets')}
          className="group p-6 text-start hover:bg-slate-50/90 transition-colors cursor-pointer bg-white"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t('kpi_critical_incidents')}</span>
            <AlertTriangle className="w-3.5 h-3.5 text-red-700 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span
              className={`font-display text-3xl font-extrabold tracking-tight font-mono tabular-nums ${
                criticalCount > 0 ? 'text-red-700' : 'text-[#0B1120]'
              }`}
            >
              {criticalCount}
            </span>
            <span className="text-[11px] text-slate-500 font-mono tabular-nums">
              {assignedToYouCount} assigned to you
            </span>
          </div>
          <div className="mt-2.5 text-xs text-slate-600">
            {openProblems.length} open problems · {pendingInquiries.length} new inquiries
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('assets_cmdb')}
          className="group p-6 text-start hover:bg-slate-50/90 transition-colors cursor-pointer bg-white"
        >
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{t('kpi_asset_inventory')}</span>
            <HardDrive className="w-3.5 h-3.5 text-blue-700 group-hover:scale-110 transition-transform" />
          </div>
          <div className="mt-2.5 flex items-baseline justify-between gap-2">
            <span className="font-display text-3xl font-extrabold tracking-tight text-[#0B1120] font-mono tabular-nums">
              {assets.length}
            </span>
            <span className="text-xs font-medium text-amber-700 font-mono tabular-nums">
              {totalPendingApprovals} {t('kpi_pending_approvals')}
            </span>
          </div>
          <div className="mt-2.5 text-xs text-slate-600">
            {assets.filter((a) => a.status === 'Assigned' || a.status === 'Operational').length} active ·{' '}
            {assets.filter((a) => a.status === 'Maintenance' || a.status === 'Degraded').length} maintenance
          </div>
        </button>
      </div>

      {/* Stored SLA Flag Counts Strip */}
      <div className="surface-elevated rounded-xl px-6 py-4.5 bg-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-bold text-[#0B1120]">Automated UTC SLA State Summary</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Server-evaluated working-hours and pause-aware SLA state across {tickets.length} workspace records
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-5 text-xs sm:border-s sm:border-slate-200/80 sm:ps-6">
            <div>
              <div className="text-slate-500">On Track</div>
              <div className="text-lg font-bold font-mono tabular-nums text-emerald-700">
                {slaFlags.on_track}
              </div>
            </div>
            <div>
              <div className="text-slate-500">At Risk</div>
              <div className="text-lg font-bold font-mono tabular-nums text-amber-700">
                {slaFlags.at_risk}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Breached</div>
              <div className="text-lg font-bold font-mono tabular-nums text-red-700">
                {slaFlags.breached}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Paused</div>
              <div className="text-lg font-bold font-mono tabular-nums text-slate-600">
                {slaFlags.paused}
              </div>
            </div>
            <div>
              <div className="text-slate-500">SLA Met</div>
              <div className="text-lg font-bold font-mono tabular-nums text-blue-700">
                {slaFlags.met}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Breakdown Strip: By Priority, Category & Department */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="surface-elevated rounded-xl p-6 bg-white space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0B1120]">Tickets by Priority</h2>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">{tickets.length} total</span>
          </div>
          <div className="space-y-2.5">
            {priorityBreakdown.map((item) => {
              const pct = tickets.length > 0 ? Math.round((item.count / tickets.length) * 100) : 0;
              const barColor =
                item.prio === 'critical'
                  ? 'bg-red-700'
                  : item.prio === 'high'
                    ? 'bg-amber-600'
                    : item.prio === 'medium'
                      ? 'bg-blue-700'
                      : 'bg-slate-400';
              return (
                <div key={item.prio} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <span className="font-mono tabular-nums text-[#0B1120] font-semibold">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-sm overflow-hidden">
                    <div style={{width: `${pct}%`}} className={`h-full ${barColor} rounded-sm transition-all`} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="surface-elevated rounded-xl p-6 bg-white space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0B1120]">Tickets by Category</h2>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">Top {categoryBreakdown.length}</span>
          </div>
          <div className="space-y-2.5">
            {categoryBreakdown.map((item) => {
              const pct = tickets.length > 0 ? Math.round((item.count / tickets.length) * 100) : 0;
              return (
                <div key={item.name} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-700 truncate">{item.name}</span>
                    <span className="font-mono tabular-nums text-[#0B1120] font-semibold shrink-0 ms-2">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-sm overflow-hidden">
                    <div style={{width: `${pct}%`}} className="h-full bg-[#0B1120] rounded-sm transition-all" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="surface-elevated rounded-xl p-6 bg-white space-y-3.5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0B1120]">Tickets by Department</h2>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">Top {departmentBreakdown.length}</span>
          </div>
          <div className="space-y-2.5">
            {departmentBreakdown.map((item) => {
              const pct = tickets.length > 0 ? Math.round((item.count / tickets.length) * 100) : 0;
              return (
                <div key={item.name} className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-700 truncate">{item.name}</span>
                    <span className="font-mono tabular-nums text-[#0B1120] font-semibold shrink-0 ms-2">
                      {item.count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-100 rounded-sm overflow-hidden">
                    <div style={{width: `${pct}%`}} className="h-full bg-blue-700 rounded-sm transition-all" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main 2-column split: 7-day Volume Chart + Agent Workload */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 surface-elevated rounded-xl p-6 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div>
              <h2 className="text-base font-bold text-[#0B1120]">
                Tickets Opened vs. Resolved
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Seven-day intake against resolved volume across all support queues
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#0B1120] inline-block" />
                Opened
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-blue-700 inline-block" />
                Resolved
              </span>
            </div>
          </div>

          <div className="flex gap-3">
            <div className="h-56 flex flex-col justify-between text-[11px] font-mono text-slate-400 tabular-nums py-1 pe-1">
              {yTicks.map((tick) => (
                <span key={tick}>{tick}</span>
              ))}
            </div>

            <div className="flex-1">
              <div className="relative h-56 flex items-end justify-between gap-3 pt-2 border-b border-slate-200">
                <div className="absolute inset-0 flex flex-col justify-between pointer-events-none">
                  {yTicks.map((tick) => (
                    <div key={tick} className="border-t border-slate-100 w-full" />
                  ))}
                </div>

                {dailyStats.map((stat) => {
                  const openedPct = Math.max(4, Math.round((stat.opened / maxChartVal) * 100));
                  const resolvedPct = Math.max(4, Math.round((stat.resolved / maxChartVal) * 100));
                  const isHovered = hoveredDay?.day === stat.day;
                  return (
                    <div
                      key={stat.day}
                      onMouseEnter={() => setHoveredDay(stat)}
                      onMouseLeave={() => setHoveredDay(null)}
                      className={`relative z-10 flex-1 h-full flex flex-col justify-end items-center rounded-t-md transition-colors cursor-default ${
                        isHovered ? 'bg-slate-100/75' : ''
                      }`}
                    >
                      <div className="w-full max-w-[56px] h-full flex items-end justify-center gap-1.5 px-1">
                        <div
                          style={{height: `${openedPct}%`}}
                          className={`w-4 sm:w-5 bg-gradient-to-t from-[#0B1120] to-slate-700 rounded-t-[3px] transition-all ${
                            hoveredDay && !isHovered ? 'opacity-55' : 'opacity-100'
                          }`}
                        />
                        <div
                          style={{height: `${resolvedPct}%`}}
                          className={`w-4 sm:w-5 bg-gradient-to-t from-blue-700 to-blue-500 rounded-t-[3px] transition-all ${
                            hoveredDay && !isHovered ? 'opacity-55' : 'opacity-100'
                          }`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-3 pt-2.5">
                {dailyStats.map((stat) => (
                  <div
                    key={stat.day}
                    className="flex-1 text-center text-[11px] font-mono text-slate-500 tabular-nums"
                  >
                    {stat.day}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600 min-h-[24px]">
            {hoveredDay ? (
              <span className="font-mono tabular-nums text-[#0B1120] font-semibold">
                {hoveredDay.day} — {hoveredDay.opened} opened · {hoveredDay.resolved} resolved (
                {hoveredDay.resolved >= hoveredDay.opened ? 'Net backlog reduced' : 'Net backlog +'}
                {hoveredDay.resolved < hoveredDay.opened ? hoveredDay.opened - hoveredDay.resolved : ''})
              </span>
            ) : (
              <span>Hover any day column to inspect daily intake and net backlog movement.</span>
            )}
            <span className="font-mono tabular-nums text-slate-500">
              7d total: {totalOpened7d} in / {totalResolved7d} out
            </span>
          </div>
        </div>

        {/* Agent Workload */}
        <div className="surface-elevated rounded-xl p-6 bg-white flex flex-col justify-between gap-5">
          <div>
            <div className="mb-3.5">
              <h2 className="text-base font-bold text-[#0B1120]">Agent Workload</h2>
              <p className="text-xs text-slate-500 mt-0.5">Active assigned incidents &amp; requests</p>
            </div>
            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {agents
                .filter((ag) => ag.roleId !== 'employee' && ag.roleId !== 'auditor' && ag.roleId !== 'viewer')
                .map((agent) => {
                  const assigned = activeTickets.filter((tk) => tk.assigneeId === agent.id);
                  const criticalOrHigh = assigned.filter(
                    (tk) => tk.priority === 'critical' || tk.priority === 'high',
                  ).length;
                  return (
                    <div key={agent.id} className="py-2.5 first:pt-0.5 last:pb-0.5 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <AgentAvatar name={agent.name} src={agent.avatar} size="sm" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#0B1120] truncate">{agent.name}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {agent.team} · {criticalOrHigh} high/crit
                          </div>
                        </div>
                      </div>
                      <div className="text-end shrink-0">
                        <span className="text-sm font-bold font-mono tabular-nums text-[#0B1120]">
                          {assigned.length}
                        </span>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Split: Next Due SLA Queue + Recent Activities */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 surface-elevated rounded-xl overflow-hidden bg-white">
          <div className="ops-panel-header">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0B1120]">Next Due SLA Queue</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Active tickets ordered by earliest resolution deadline
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('tickets')}
              className="text-xs font-semibold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              View all tickets
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {urgentQueue.length === 0 ? (
            <div className="px-5 py-10 text-center text-sm text-slate-500">
              All active support tickets are resolved. No pending SLA deadlines.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead className="ops-table-head">
                  <tr>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Ticket</th>
                    <th className="py-2.5 px-4 font-semibold">Subject &amp; Queue</th>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Priority / Status</th>
                    <th className="py-2.5 px-4 text-end whitespace-nowrap font-semibold">SLA Clock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {urgentQueue.map((ticket) => {
                    const policy = slaPolicies.find((p) => p.priority === ticket.priority);
                    const sla = computeSlaInfo(ticket, policy);
                    return (
                      <tr
                        key={ticket.id}
                        onClick={() => onSelectTicket(ticket.id)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4 font-mono text-xs font-semibold text-slate-700 tabular-nums whitespace-nowrap">
                          {ticket.ticketNumber || ticket.id}
                        </td>
                        <td className="py-3 px-4 max-w-sm">
                          <div className="font-medium text-[#0B1120] truncate">{ticket.subject}</div>
                          <div className="text-xs text-slate-500 truncate mt-0.5">
                            {kindLabel(ticket.kind)} · {ticket.queue} · {ticket.requesterName}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-xs">
                          <span
                            className={
                              ticket.priority === 'critical'
                                ? 'font-semibold text-red-700'
                                : ticket.priority === 'high'
                                  ? 'font-semibold text-amber-700'
                                  : 'text-slate-700'
                            }
                          >
                            {priorityLabel(ticket.priority)}
                          </span>
                          <span className="mx-1.5 text-slate-300" aria-hidden="true">
                            /
                          </span>
                          <span className="text-slate-600">
                            {statusLabel(ticket.status, ticket.lifecycleStatus)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-end whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-end gap-1.5 text-xs font-mono tabular-nums ${
                              sla.state === 'breached'
                                ? 'text-red-700 font-semibold'
                                : sla.state === 'at_risk'
                                  ? 'text-amber-700 font-semibold'
                                  : sla.state === 'paused'
                                    ? 'text-slate-500'
                                    : 'text-emerald-700'
                            }`}
                          >
                            {sla.state === 'breached' ? (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            ) : sla.state === 'at_risk' || sla.state === 'paused' ? (
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            )}
                            <span>{sla.countdown}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Recent Activities */}
        <div className="xl:col-span-5 surface-elevated rounded-xl overflow-hidden bg-white">
          <div className="ops-panel-header">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0B1120] flex items-center gap-2">
                <Activity className="w-4 h-4 text-blue-700" />
                Recent Activities
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Live ticket replies, SLA events, asset updates, and audit logs
              </p>
            </div>
          </div>

          <div className="divide-y divide-slate-100 max-h-[370px] overflow-y-auto">
            {recentTicketActivity.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No recent activity recorded.
              </div>
            ) : (
              recentTicketActivity.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.ticketId.startsWith('OPS-')) {
                      onSelectTicket(item.ticketId);
                    } else {
                      onNavigateTab('governance');
                    }
                  }}
                  className="w-full text-start px-6 py-3.5 hover:bg-slate-50/80 transition-colors cursor-pointer block"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#0B1120]">
                      <span className="font-mono text-blue-700 me-1.5">{item.ticketId}</span>
                      {item.actor}
                    </span>
                    <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                      {formatRelativeTime(item.timestamp)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{item.summary}</p>
                </button>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
