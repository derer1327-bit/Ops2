import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  PauseCircle,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {useI18n} from '../i18n/I18nContext';
import {formatDuration, formatRelativeTime, priorityLabel} from '../lib/opslyFormat';
import type {
  BusinessCalendar,
  SlaEventRecord,
  SlaPolicy,
  Ticket,
} from '../types/opsly';

interface SlaEngineViewProps {
  tickets: Ticket[];
  slaPolicies: SlaPolicy[];
  businessCalendars: BusinessCalendar[];
  slaEvents: SlaEventRecord[];
  teams: string[];
  canEditSla: boolean;
  onEvaluateSla: () => Promise<void>;
  onUpdatePolicy: (
    id: string,
    patch: Partial<SlaPolicy>,
  ) => Promise<void>;
  onCreateCalendar: (payload: {
    name: string;
    timezone: string;
    startHour: number;
    endHour: number;
    workdays: number[];
  }) => Promise<void>;
  onAddHoliday: (calId: string, payload: {date: string; name: string}) => Promise<void>;
  onDeleteHoliday: (calId: string, holId: string) => Promise<void>;
  onOpenTicket: (ticketId: string) => void;
}

const TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Asia/Riyadh',
  'Asia/Dubai',
  'Asia/Singapore',
];

export function SlaEngineView({
  tickets,
  slaPolicies,
  businessCalendars,
  slaEvents,
  teams,
  canEditSla,
  onEvaluateSla,
  onUpdatePolicy,
  onCreateCalendar,
  onAddHoliday,
  onDeleteHoliday,
  onOpenTicket,
}: SlaEngineViewProps) {
  const {t} = useI18n();
  const [evaluating, setEvaluating] = useState(false);
  const [tab, setTab] = useState<'monitor' | 'policies' | 'calendars' | 'history'>('monitor');

  // New calendar form
  const [calName, setCalName] = useState('');
  const [calTz, setCalTz] = useState('Asia/Riyadh');
  const [calStart, setCalStart] = useState(8);
  const [calEnd, setCalEnd] = useState(18);
  const [holidayInputs, setHolidayInputs] = useState<Record<string, {date: string; name: string}>>({});

  const activeTickets = useMemo(
    () =>
      tickets.filter(
        (tk) => tk.status !== 'resolved' && tk.status !== 'closed' && tk.status !== 'cancelled',
      ),
    [tickets],
  );

  const runningCount = activeTickets.filter((tk) => tk.slaFlag === 'on_track').length;
  const approachingCount = activeTickets.filter((tk) => tk.slaFlag === 'at_risk').length;
  const breachedCount = tickets.filter((tk) => tk.slaFlag === 'breached').length;
  const pausedCount = activeTickets.filter(
    (tk) => tk.slaFlag === 'paused' || Boolean(tk.slaPausedAt),
  ).length;
  const compliancePct =
    tickets.length > 0
      ? Math.round(((tickets.length - breachedCount) / tickets.length) * 100)
      : 100;

  async function handleRunSweep() {
    setEvaluating(true);
    try {
      await onEvaluateSla();
    } finally {
      setEvaluating(false);
    }
  }

  async function handleCreateCal(e: React.FormEvent) {
    e.preventDefault();
    if (!calName.trim()) return;
    await onCreateCalendar({
      name: calName.trim(),
      timezone: calTz,
      startHour: Number(calStart),
      endHour: Number(calEnd),
      workdays: [1, 2, 3, 4, 5],
    });
    setCalName('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">SLA Engine · UTC Clocks</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            {t('page_sla')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Automated UTC backend SLA clock engine with business hours, holidays, warning thresholds, pause/resume, and escalations.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="ops-segmented">
            {(
              [
                {id: 'monitor', label: 'Live Monitor'},
                {id: 'policies', label: 'SLA Policies'},
                {id: 'calendars', label: 'Calendars & Holidays'},
                {id: 'history', label: `History (${slaEvents.length})`},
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

          {canEditSla && (
            <button
              type="button"
              disabled={evaluating}
              onClick={handleRunSweep}
              className="ops-btn-primary"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{evaluating ? 'Evaluating...' : 'Run UTC SLA Sweep'}</span>
            </button>
          )}
        </div>
      </div>

      {/* 5-KPI SLA Summary Strip */}
      <div className="surface-elevated rounded-xl overflow-hidden grid grid-cols-2 lg:grid-cols-5 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80">
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Compliance Rate</div>
          <div className="mt-2 font-display text-2xl font-extrabold font-mono tabular-nums text-emerald-700">
            {compliancePct}%
          </div>
          <div className="text-[11px] text-slate-500 mt-1">{tickets.length} tracked tickets</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Running (On Track)</div>
          <div className="mt-2 font-display text-2xl font-extrabold font-mono tabular-nums text-[#0B1120]">
            {runningCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Active clocks ticking</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Approaching Deadline</div>
          <div className="mt-2 font-display text-2xl font-extrabold font-mono tabular-nums text-amber-700">
            {approachingCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Past warning threshold</div>
        </div>
        <div className="p-5">
          <div className="text-xs font-medium text-slate-500">Breached SLAs</div>
          <div className="mt-2 font-display text-2xl font-extrabold font-mono tabular-nums text-red-700">
            {breachedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Escalation triggered</div>
        </div>
        <div className="p-5 col-span-2 lg:col-span-1">
          <div className="text-xs font-medium text-slate-500">Paused SLAs</div>
          <div className="mt-2 font-display text-2xl font-extrabold font-mono tabular-nums text-blue-700">
            {pausedCount}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">Waiting / Pending</div>
        </div>
      </div>

      {tab === 'monitor' && (
        <div className="surface-elevated rounded-xl overflow-hidden">
          <div className="ops-panel-header">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0B1120]">
                Active SLA Clocks (UTC)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Persisted response and resolution deadlines computed server-side against calendar rules.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto bg-white">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="ops-table-head">
                  <th className="py-2.5 px-4 text-start">Ticket</th>
                  <th className="py-2.5 px-4 text-start">Subject &amp; Team</th>
                  <th className="py-2.5 px-4 text-start">Priority</th>
                  <th className="py-2.5 px-4 text-start">First Response</th>
                  <th className="py-2.5 px-4 text-start">Resolution Due (UTC)</th>
                  <th className="py-2.5 px-4 text-end">State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {activeTickets
                  .slice()
                  .sort((a, b) => new Date(a.slaDueAt).getTime() - new Date(b.slaDueAt).getTime())
                  .map((tk) => (
                    <tr
                      key={tk.id}
                      onClick={() => onOpenTicket(tk.id)}
                      className="hover:bg-slate-50 cursor-pointer"
                    >
                      <td className="py-3 px-4 font-mono font-semibold text-blue-700 whitespace-nowrap">
                        {tk.ticketNumber || tk.id}
                      </td>
                      <td className="py-3 px-4 max-w-xs">
                        <div className="font-semibold text-[#0B1120] truncate">{tk.subject}</div>
                        <div className="text-[11px] text-slate-500">{tk.team}</div>
                      </td>
                      <td className="py-3 px-4 font-medium">{priorityLabel(tk.priority)}</td>
                      <td className="py-3 px-4 font-mono">
                        {tk.slaFirstResponseMet ? (
                          <span className="text-emerald-700">Met</span>
                        ) : tk.slaResponseDueAt ? (
                          <span className="text-slate-600">
                            {new Date(tk.slaResponseDueAt).toISOString().slice(11, 16)} UTC
                          </span>
                        ) : (
                          'Tracked'
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                        {new Date(tk.slaDueAt).toISOString().replace('T', ' ').slice(0, 16)} UTC
                      </td>
                      <td className="py-3 px-4 text-end whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            tk.slaFlag === 'breached'
                              ? 'text-red-700'
                              : tk.slaFlag === 'at_risk'
                                ? 'text-amber-700'
                                : tk.slaFlag === 'paused'
                                  ? 'text-blue-700'
                                  : 'text-emerald-700'
                          }`}
                        >
                          {tk.slaFlag === 'breached' ? (
                            <AlertTriangle className="w-3.5 h-3.5" />
                          ) : tk.slaFlag === 'paused' ? (
                            <PauseCircle className="w-3.5 h-3.5" />
                          ) : tk.slaFlag === 'at_risk' ? (
                            <Clock className="w-3.5 h-3.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          )}
                          <span className="capitalize">{tk.slaFlag.replace('_', ' ')}</span>
                        </span>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'policies' && (
        <div className="surface-elevated rounded-xl overflow-hidden">
          <div className="ops-panel-header">
            <div>
              <h2 className="font-display text-sm font-bold text-[#0B1120]">
                Configurable Priority SLA Policies (P1–P4)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Response &amp; resolution targets, warning thresholds, pause-on-pending toggle, and escalation targets.
              </p>
            </div>
          </div>
          <div className="overflow-x-auto bg-white">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="ops-table-head">
                  <th className="py-2.5 px-4 text-start">Priority</th>
                  <th className="py-2.5 px-4 text-start">First Response</th>
                  <th className="py-2.5 px-4 text-start">Resolution Target</th>
                  <th className="py-2.5 px-4 text-start">Warning %</th>
                  <th className="py-2.5 px-4 text-start">Calendar &amp; Pause</th>
                  <th className="py-2.5 px-4 text-start">Escalation Team</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {slaPolicies.map((pol) => (
                  <tr key={pol.id}>
                    <td className="py-3 px-4 font-bold text-[#0B1120]">
                      {priorityLabel(pol.priority)}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={5}
                          disabled={!canEditSla}
                          value={pol.firstResponseMinutes}
                          onChange={(e) =>
                            onUpdatePolicy(pol.id, {
                              firstResponseMinutes: Math.max(5, Number(e.target.value) || 15),
                            })
                          }
                          className="w-20 px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                        />
                        <span className="text-slate-500">({formatDuration(pol.firstResponseMinutes)})</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={15}
                          disabled={!canEditSla}
                          value={pol.resolutionMinutes}
                          onChange={(e) =>
                            onUpdatePolicy(pol.id, {
                              resolutionMinutes: Math.max(15, Number(e.target.value) || 60),
                            })
                          }
                          className="w-24 px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                        />
                        <span className="text-slate-500">({formatDuration(pol.resolutionMinutes)})</span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <input
                        type="number"
                        min={50}
                        max={99}
                        disabled={!canEditSla}
                        value={pol.warningThresholdPct ?? 75}
                        onChange={(e) =>
                          onUpdatePolicy(pol.id, {
                            warningThresholdPct: Math.min(99, Math.max(50, Number(e.target.value) || 75)),
                          })
                        }
                        className="w-16 px-2 py-1 border border-slate-300 rounded font-mono tabular-nums"
                      />
                      %
                    </td>
                    <td className="py-3 px-4 space-y-1.5">
                      <select
                        disabled={!canEditSla}
                        value={pol.calendarId || businessCalendars[0]?.id || 'cal-hq'}
                        onChange={(e) => onUpdatePolicy(pol.id, {calendarId: e.target.value})}
                        className="w-full px-2 py-1 border border-slate-300 rounded bg-white"
                      >
                        {businessCalendars.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.timezone})
                          </option>
                        ))}
                      </select>
                      <div className="flex items-center gap-3">
                        <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!canEditSla}
                            checked={pol.workingHoursOnly}
                            onChange={(e) =>
                              onUpdatePolicy(pol.id, {workingHoursOnly: e.target.checked})
                            }
                          />
                          <span>Business hrs</span>
                        </label>
                        <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                          <input
                            type="checkbox"
                            disabled={!canEditSla}
                            checked={pol.pauseOnPending !== false}
                            onChange={(e) =>
                              onUpdatePolicy(pol.id, {pauseOnPending: e.target.checked})
                            }
                          />
                          <span>Pause on Pending</span>
                        </label>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        disabled={!canEditSla}
                        value={pol.escalationTargetTeam || teams[0] || 'Core Triage'}
                        onChange={(e) => onUpdatePolicy(pol.id, {escalationTargetTeam: e.target.value})}
                        className="px-2 py-1 border border-slate-300 rounded bg-white"
                      >
                        {teams.map((tm) => (
                          <option key={tm} value={tm}>
                            {tm}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'calendars' && (
        <div className="space-y-4">
          {canEditSla && (
            <form onSubmit={handleCreateCal} className="surface-elevated rounded-xl p-5 flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Calendar Name</label>
                <input
                  type="text"
                  required
                  value={calName}
                  onChange={(e) => setCalName(e.target.value)}
                  placeholder="e.g., MENA Regional Desk"
                  className="ops-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Timezone</label>
                <select
                  value={calTz}
                  onChange={(e) => setCalTz(e.target.value)}
                  className="ops-select"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Start Hour</label>
                <input
                  type="number"
                  min={0}
                  max={23}
                  value={calStart}
                  onChange={(e) => setCalStart(Number(e.target.value))}
                  className="ops-input !w-20 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">End Hour</label>
                <input
                  type="number"
                  min={1}
                  max={24}
                  value={calEnd}
                  onChange={(e) => setCalEnd(Number(e.target.value))}
                  className="ops-input !w-20 font-mono tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="ops-btn-dark"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Calendar
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {businessCalendars.map((cal) => {
              const draft = holidayInputs[cal.id] || {date: '', name: ''};
              return (
                <div key={cal.id} className="surface-elevated rounded-xl p-5 space-y-4">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="text-xs font-mono text-blue-700">{cal.timezone}</div>
                      <h3 className="font-display text-base font-bold text-[#0B1120] mt-0.5">
                        {cal.name}
                      </h3>
                      <div className="text-xs text-slate-500 font-mono mt-0.5">
                        {String(cal.startHour).padStart(2, '0')}:00 –{' '}
                        {String(cal.endHour).padStart(2, '0')}:00 · Mon–Fri
                      </div>
                    </div>
                    <CalendarDays className="w-5 h-5 text-slate-400" />
                  </div>

                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="text-xs font-semibold text-[#0B1120]">
                      Holiday Exclusions ({cal.holidays.length})
                    </div>
                    {cal.holidays.length === 0 ? (
                      <div className="text-xs text-slate-400">No holidays configured.</div>
                    ) : (
                      <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                        {cal.holidays.map((hol) => (
                          <div
                            key={hol.id}
                            className="px-3 py-1.5 flex items-center justify-between text-xs"
                          >
                            <div>
                              <span className="font-mono font-semibold text-[#0B1120] me-2">
                                {hol.date}
                              </span>
                              <span className="text-slate-600">{hol.name}</span>
                            </div>
                            {canEditSla && (
                              <button
                                type="button"
                                onClick={() => onDeleteHoliday(cal.id, hol.id)}
                                className="text-slate-400 hover:text-red-700 cursor-pointer"
                                aria-label="Delete holiday"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {canEditSla && (
                      <div className="flex items-center gap-2 pt-1">
                        <input
                          type="date"
                          value={draft.date}
                          onChange={(e) =>
                            setHolidayInputs((prev) => ({
                              ...prev,
                              [cal.id]: {...draft, date: e.target.value},
                            }))
                          }
                          className="px-2 py-1 text-xs border border-slate-300 rounded font-mono"
                        />
                        <input
                          type="text"
                          value={draft.name}
                          onChange={(e) =>
                            setHolidayInputs((prev) => ({
                              ...prev,
                              [cal.id]: {...draft, name: e.target.value},
                            }))
                          }
                          placeholder="Holiday name..."
                          className="flex-1 px-2 py-1 text-xs border border-slate-300 rounded"
                        />
                        <button
                          type="button"
                          onClick={async () => {
                            if (!draft.date || !draft.name.trim()) return;
                            await onAddHoliday(cal.id, {date: draft.date, name: draft.name.trim()});
                            setHolidayInputs((prev) => ({
                              ...prev,
                              [cal.id]: {date: '', name: ''},
                            }));
                          }}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-blue-700 rounded hover:bg-blue-800 cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === 'history' && (
        <div className="surface-elevated rounded-xl overflow-hidden bg-white">
          <div className="ops-panel-header">
            <h2 className="font-display text-sm font-bold text-[#0B1120]">SLA Engine Audit Events</h2>
          </div>
          <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
            {slaEvents.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No SLA clock state transitions recorded yet. Run a UTC SLA Sweep or update ticket states.
              </div>
            ) : (
              slaEvents.map((ev) => (
                <div key={ev.id} className="px-5 py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <button
                      type="button"
                      onClick={() => onOpenTicket(ev.ticketId)}
                      className="font-mono font-semibold text-blue-700 hover:underline me-2 cursor-pointer"
                    >
                      {ev.ticketId}
                    </button>
                    <span className="font-semibold uppercase text-slate-700 me-2">{ev.eventType}</span>
                    <span className="text-slate-600">{ev.detail}</span>
                  </div>
                  <span className="font-mono text-[11px] text-slate-400 shrink-0">
                    {formatRelativeTime(ev.timestamp)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
