import {AlertTriangle, Clock, Eye, FileText, Paperclip, Search} from 'lucide-react';
import {useMemo, useState} from 'react';
import {
  computeSlaInfo,
  formatRelativeTime,
  priorityLabel,
  statusLabel,
} from '../lib/opslyFormat';
import type {Agent, AuditEntry, SlaPolicy, Ticket, TicketPriority} from '../types/opsly';
import {AgentAvatar} from './AgentAvatar';

interface IncidentsReadOnlyViewProps {
  tickets: Ticket[];
  agents: Agent[];
  slaPolicies: SlaPolicy[];
  auditLog: AuditEntry[];
  onDownloadAttachment: (attId: string, fileName: string) => Promise<void>;
}

export function IncidentsReadOnlyView({
  tickets,
  agents,
  slaPolicies,
  auditLog,
  onDownloadAttachment,
}: IncidentsReadOnlyViewProps) {
  const [search, setSearch] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TicketPriority>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const incidents = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (t.kind !== 'incident') return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (!q) return true;
      return (
        t.id.toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.team.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.requesterName.toLowerCase().includes(q)
      );
    });
  }, [tickets, search, priorityFilter]);

  const selectedIncident = useMemo(
    () => incidents.find((i) => i.id === selectedId) || incidents[0] || null,
    [incidents, selectedId],
  );

  const timeline = useMemo(() => {
    if (!selectedIncident) return [];
    const items: Array<{id: string; timestamp: string; actor: string; label: string; summary: string}> = [
      {
        id: 'opened',
        timestamp: selectedIncident.createdAt,
        actor: selectedIncident.requesterName,
        label: 'Incident Opened',
        summary: `Logged via ${selectedIncident.channel} · Team: ${selectedIncident.team} · Category: ${selectedIncident.category}`,
      },
    ];
    for (const c of selectedIncident.comments) {
      if (c.visibility === 'internal' && c.authorRole !== 'system') continue;
      items.push({
        id: c.id,
        timestamp: c.createdAt,
        actor: c.authorName,
        label: c.authorRole === 'system' ? 'Event' : 'Update',
        summary: c.body,
      });
    }
    for (const aud of auditLog) {
      if (aud.entityId === selectedIncident.id) {
        items.push({
          id: aud.id,
          timestamp: aud.timestamp,
          actor: aud.actorName,
          label: aud.action,
          summary: aud.summary,
        });
      }
    }
    return items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [selectedIncident, auditLog]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Incident Feed · Read-Only</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">Incident List</h1>
          <p className="text-sm text-slate-600 mt-1">
            Read-only operational feed of incident tickets in this organization workspace.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 px-3.5 py-2 surface-elevated rounded-lg text-xs text-slate-700 self-start sm:self-auto">
          <Eye className="w-3.5 h-3.5 text-blue-700 shrink-0" />
          <span>Read-only view · Triage and assign tickets in Service Desk</span>
        </div>
      </div>

      <div className="surface-elevated rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | TicketPriority)}
            aria-label="Filter incidents by priority"
            className="ops-select w-auto py-1.5 text-xs"
          >
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <span className="text-xs text-slate-500 font-mono tabular-nums">
            {incidents.length} incident{incidents.length === 1 ? '' : 's'}
          </span>
        </div>

        <div className="relative sm:w-72">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search incident ID, subject, team..."
            className="ops-input ps-8 py-1.5 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-7 surface-elevated rounded-xl overflow-hidden">
          {incidents.length === 0 ? (
            <div className="p-12 text-center text-xs text-slate-500">
              No incidents match the current filter in this workspace.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead className="ops-table-head">
                  <tr>
                    <th className="py-2.5 px-4 whitespace-nowrap font-semibold">Incident</th>
                    <th className="py-2.5 px-3 font-semibold">Subject &amp; Routing</th>
                    <th className="py-2.5 px-3 whitespace-nowrap font-semibold">Priority / Status</th>
                    <th className="py-2.5 px-3 whitespace-nowrap font-semibold">Assignee</th>
                    <th className="py-2.5 px-4 text-end whitespace-nowrap font-semibold">SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {incidents.map((inc) => {
                    const assignee = agents.find((a) => a.id === inc.assigneeId);
                    const policy = slaPolicies.find((p) => p.priority === inc.priority);
                    const sla = computeSlaInfo(inc, policy);
                    const isSelected = selectedIncident?.id === inc.id;
                    return (
                      <tr
                        key={inc.id}
                        onClick={() => setSelectedId(inc.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3 px-4 font-mono text-xs font-medium text-slate-700 whitespace-nowrap align-top">
                          {inc.id}
                        </td>
                        <td className="py-3 px-3 align-top max-w-xs">
                          <div className="font-medium text-slate-900 line-clamp-1">{inc.subject}</div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">
                            {inc.team} · {inc.category} · {inc.requesterName}
                          </div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-xs align-top">
                          <span
                            className={
                              inc.priority === 'critical'
                                ? 'font-semibold text-red-700'
                                : inc.priority === 'high'
                                  ? 'font-medium text-amber-700'
                                  : 'text-slate-700'
                            }
                          >
                            {priorityLabel(inc.priority)}
                          </span>
                          <span className="mx-1.5 text-slate-300">/</span>
                          <span className="text-slate-600">{statusLabel(inc.status)}</span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap align-top">
                          {assignee ? (
                            <div className="flex items-center gap-2 text-xs text-slate-700">
                              <AgentAvatar name={assignee.name} src={assignee.avatar} size="xs" />
                              <span>{assignee.name}</span>
                            </div>
                          ) : (
                            <span className="text-xs text-slate-400">Unassigned</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap align-top">
                          <span
                            className={`inline-flex items-center gap-1 ${
                              sla.state === 'breached'
                                ? 'text-red-700 font-semibold'
                                : sla.state === 'at_risk'
                                  ? 'text-amber-700 font-medium'
                                  : 'text-slate-600'
                            }`}
                          >
                            {sla.state === 'breached' ? (
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            ) : (
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                            )}
                            {sla.countdown}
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

        {/* Read-only Detail & Activity Timeline */}
        <div className="xl:col-span-5 surface-elevated rounded-xl overflow-hidden">
          {!selectedIncident ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Select an incident to inspect its timeline.
            </div>
          ) : (
            <div>
              <div className="px-5 py-4 border-b border-slate-200">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-[#0B1120]">{selectedIncident.id}</span>
                  <span className="font-mono tabular-nums">
                    Updated {formatRelativeTime(selectedIncident.updatedAt)}
                  </span>
                </div>
                <h2 className="font-display text-base font-bold text-[#0B1120] mt-1">
                  {selectedIncident.subject}
                </h2>
                <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-slate-600 pt-2.5 border-t border-slate-100">
                  <div>
                    Team: <span className="font-medium text-[#0B1120]">{selectedIncident.team}</span>
                  </div>
                  <div>
                    Category: <span className="font-medium text-[#0B1120]">{selectedIncident.category}</span>
                  </div>
                  <div>
                    Status:{' '}
                    <span className="font-medium text-[#0B1120]">
                      {statusLabel(selectedIncident.status)}
                    </span>
                  </div>
                  <div>
                    Priority:{' '}
                    <span className="font-medium text-[#0B1120]">
                      {priorityLabel(selectedIncident.priority)}
                    </span>
                  </div>
                  <div>
                    Requester:{' '}
                    <span className="font-medium text-[#0B1120]">{selectedIncident.requesterName}</span>
                  </div>
                  <div>
                    Assignee:{' '}
                    <span className="font-medium text-[#0B1120]">
                      {agents.find((a) => a.id === selectedIncident.assigneeId)?.name || 'Unassigned'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50/70">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mb-1">Description</div>
                <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                  {selectedIncident.description}
                </p>
                {selectedIncident.attachments.length > 0 && (
                  <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span className="inline-flex items-center gap-1 text-slate-500 font-medium">
                      <Paperclip className="w-3.5 h-3.5" />
                      Attachments:
                    </span>
                    {selectedIncident.attachments.map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => onDownloadAttachment(att.id, att.fileName)}
                        className="inline-flex items-center gap-1.5 text-blue-700 font-medium hover:underline cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        {att.fileName}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-5">
                <div className="text-xs font-semibold text-[#0B1120] mb-3">
                  Read-Only Activity Timeline ({timeline.length})
                </div>
                <div className="space-y-2.5 max-h-[340px] overflow-y-auto">
                  {timeline.map((item) => (
                    <div
                      key={item.id}
                      className="px-3.5 py-2.5 border border-slate-200/90 bg-slate-50/50 rounded-lg text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between text-slate-500">
                        <span className="font-mono font-semibold text-[#0B1120]">{item.label}</span>
                        <span className="font-mono tabular-nums">{formatRelativeTime(item.timestamp)}</span>
                      </div>
                      <div className="text-slate-700">{item.summary}</div>
                      <div className="text-slate-500">Actor: {item.actor}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
