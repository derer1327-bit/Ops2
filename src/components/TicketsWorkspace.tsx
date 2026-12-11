import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  GitMerge,
  Link2,
  Lock,
  MessageSquare,
  Paperclip,
  RotateCcw,
  Search,
  Send,
  Star,
  X,
  Zap,
} from 'lucide-react';
import {useMemo, useRef, useState} from 'react';
import {downloadCsv} from '../lib/csvExport';
import {
  computeSlaInfo,
  formatRelativeTime,
  kindLabel,
  priorityLabel,
  statusLabel,
} from '../lib/opslyFormat';
import {lifecycleToTicketStatus, ticketStatusToLifecycle} from '../lib/rbac';
import type {
  Agent,
  AssetItem,
  AuditEntry,
  CannedResponse,
  IncidentLifecycleStatus,
  KnowledgeArticle,
  SlaPolicy,
  Ticket,
  TicketPriority,
  TicketStatus,
} from '../types/opsly';
import {AgentAvatar} from './AgentAvatar';

interface TicketsWorkspaceProps {
  teams: string[];
  categories: string[];
  tickets: Ticket[];
  agents: Agent[];
  assets: AssetItem[];
  articles: KnowledgeArticle[];
  cannedResponses: CannedResponse[];
  slaPolicies: SlaPolicy[];
  auditLog: AuditEntry[];
  activeAgent: Agent;
  isEmployeeViewer?: boolean;
  canCreate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  selectedTicketId: string | null;
  onSelectTicket: (id: string | null) => void;
  onUpdateTicket: (id: string, patch: Partial<Ticket>) => Promise<void>;
  onEscalateTicket?: (id: string, reason: string, targetTeam?: string) => Promise<void>;
  onReopenTicket?: (id: string, reason: string) => Promise<void>;
  onLinkTickets?: (id: string, relatedTicketId: string, markDuplicate?: boolean) => Promise<void>;
  onBulkUpdate: (payload: {
    ids: string[];
    status?: TicketStatus;
    priority?: TicketPriority;
    assigneeId?: string | null;
    team?: string;
  }) => Promise<void>;
  onAddComment: (id: string, visibility: 'public' | 'internal', body: string) => Promise<void>;
  onToggleWatcher: (ticketId: string, agentId: string, action: 'add' | 'remove') => Promise<void>;
  onUploadAttachment: (
    ticketId: string,
    payload: {fileName: string; mimeType: string; base64Data: string; file?: File},
  ) => Promise<void>;
  onDownloadAttachment: (attId: string, fileName: string) => Promise<void>;
  onSubmitCsat: (ticketId: string, score: 1 | 2 | 3 | 4 | 5, note: string) => Promise<void>;
  onMergeTickets: (targetId: string, sourceIds: string[]) => Promise<void>;
  onOpenNewTicket: () => void;
}

type StatusFilter = 'active' | 'all' | TicketStatus;

const LIFECYCLE_OPTIONS: IncidentLifecycleStatus[] = [
  'New',
  'Assigned',
  'In Progress',
  'Pending',
  'Resolved',
  'Closed',
  'Cancelled',
];

export function TicketsWorkspace({
  teams: orgTeams,
  categories: orgCategories,
  tickets,
  agents,
  assets,
  articles,
  cannedResponses,
  slaPolicies,
  auditLog,
  activeAgent,
  isEmployeeViewer = false,
  canCreate,
  canEdit,
  canApprove,
  selectedTicketId,
  onSelectTicket,
  onUpdateTicket,
  onEscalateTicket,
  onReopenTicket,
  onLinkTickets,
  onBulkUpdate,
  onAddComment,
  onToggleWatcher,
  onUploadAttachment,
  onDownloadAttachment,
  onSubmitCsat,
  onMergeTickets,
  onOpenNewTicket,
}: TicketsWorkspaceProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('active');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [teamFilter, setTeamFilter] = useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | TicketPriority>('all');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [mergeTargetId, setMergeTargetId] = useState<string | null>(null);
  const [isMerging, setIsMerging] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'thread' | 'timeline'>('thread');

  const [replyVisibility, setReplyVisibility] = useState<'public' | 'internal'>('public');
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [selectedKbId, setSelectedKbId] = useState('');
  const [selectedCannedId, setSelectedCannedId] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [csatScore, setCsatScore] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [csatNote, setCsatNote] = useState('');
  const [savingCsat, setSavingCsat] = useState(false);

  const [showEscalateBox, setShowEscalateBox] = useState(false);
  const [escalateReason, setEscalateReason] = useState('');
  const [escalateTeam, setEscalateTeam] = useState('');
  const [showReopenBox, setShowReopenBox] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [showLinkBox, setShowLinkBox] = useState(false);
  const [linkTargetId, setLinkTargetId] = useState('');
  const [linkAsDuplicate, setLinkAsDuplicate] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const categories = useMemo(
    () =>
      Array.from(
        new Set([...orgCategories, ...tickets.map((t) => t.category || 'General Support')]),
      ).sort(),
    [orgCategories, tickets],
  );
  const teams = useMemo(
    () =>
      Array.from(
        new Set([...orgTeams, ...tickets.map((t) => t.team || t.queue || 'Core Triage')]),
      ).sort(),
    [orgTeams, tickets],
  );

  const filteredTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter === 'active') {
        if (t.status === 'resolved' || t.status === 'closed' || t.status === 'cancelled') return false;
      } else if (statusFilter !== 'all' && t.status !== statusFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && t.category !== categoryFilter) return false;
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) return false;
      if (teamFilter !== 'all' && (t.team || t.queue) !== teamFilter) return false;

      if (assigneeFilter === 'assigned_to_me' && t.assigneeId !== activeAgent.id) return false;
      else if (assigneeFilter === 'unassigned' && t.assigneeId !== null) return false;
      else if (assigneeFilter === 'watching' && !t.watchers.includes(activeAgent.id)) return false;
      else if (
        assigneeFilter !== 'all' &&
        assigneeFilter !== 'assigned_to_me' &&
        assigneeFilter !== 'unassigned' &&
        assigneeFilter !== 'watching' &&
        t.assigneeId !== assigneeFilter
      ) {
        return false;
      }

      if (!q) return true;
      return (
        t.id.toLowerCase().includes(q) ||
        (t.ticketNumber || '').toLowerCase().includes(q) ||
        t.subject.toLowerCase().includes(q) ||
        t.requesterName.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        (t.team || t.queue).toLowerCase().includes(q)
      );
    });
  }, [
    tickets,
    search,
    statusFilter,
    categoryFilter,
    teamFilter,
    assigneeFilter,
    priorityFilter,
    activeAgent.id,
  ]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId],
  );

  const visibleComments = useMemo(() => {
    if (!selectedTicket) return [];
    if (!isEmployeeViewer) return selectedTicket.comments;
    return selectedTicket.comments.filter((c) => c.visibility !== 'internal');
  }, [selectedTicket, isEmployeeViewer]);

  const selectedSla = useMemo(() => {
    if (!selectedTicket) return null;
    const policy = slaPolicies.find((p) => p.priority === selectedTicket.priority);
    return computeSlaInfo(selectedTicket, policy);
  }, [selectedTicket, slaPolicies]);

  const unifiedTimeline = useMemo(() => {
    if (!selectedTicket) return [];
    const items: Array<{
      id: string;
      timestamp: string;
      actor: string;
      badge: string;
      summary: string;
    }> = [
      {
        id: 'created',
        timestamp: selectedTicket.createdAt,
        actor: selectedTicket.requesterName,
        badge: 'Opened',
        summary: `Ticket ${selectedTicket.ticketNumber || selectedTicket.id} opened via ${selectedTicket.channel} in ${selectedTicket.queue} (${selectedTicket.category}).`,
      },
    ];

    for (const h of selectedTicket.history || []) {
      items.push({
        id: `hist-${h.id}`,
        timestamp: h.timestamp,
        actor: h.actorName,
        badge: h.field.toUpperCase(),
        summary:
          h.note ||
          `${h.field} changed${h.oldValue ? ` from ${h.oldValue}` : ''}${h.newValue ? ` to ${h.newValue}` : ''}`,
      });
    }

    for (const c of visibleComments) {
      items.push({
        id: `comment-${c.id}`,
        timestamp: c.createdAt,
        actor: c.authorName,
        badge:
          c.authorRole === 'system'
            ? 'System Event'
            : c.visibility === 'internal'
              ? 'Internal Note'
              : 'Public Reply',
        summary: c.body,
      });
    }

    if (!isEmployeeViewer) {
      for (const entry of auditLog) {
        if (entry.entityId === selectedTicket.id) {
          items.push({
            id: `aud-${entry.id}`,
            timestamp: entry.timestamp,
            actor: `${entry.actorName} (${entry.actorRole})`,
            badge: entry.action,
            summary: entry.summary,
          });
        }
      }
    }

    return items.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [selectedTicket, visibleComments, auditLog, isEmployeeViewer]);

  function toggleChecked(id: string) {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleAllVisible() {
    const visibleIds = filteredTickets.map((t) => t.id);
    const allChecked = visibleIds.length > 0 && visibleIds.every((id) => checkedIds.includes(id));
    if (allChecked) {
      setCheckedIds((prev) => prev.filter((id) => !visibleIds.includes(id)));
    } else {
      setCheckedIds((prev) => Array.from(new Set([...prev, ...visibleIds])));
    }
  }

  async function applyBulkPatch(patch: {
    status?: TicketStatus;
    priority?: TicketPriority;
    assigneeId?: string | null;
    team?: string;
  }) {
    if (!canEdit || checkedIds.length === 0) return;
    await onBulkUpdate({ids: checkedIds, ...patch});
    setCheckedIds([]);
  }

  function openMergeConfirmation() {
    if (checkedIds.length < 2 || !canApprove) return;
    setMergeTargetId(checkedIds[0]);
  }

  async function confirmMerge() {
    if (!mergeTargetId || checkedIds.length < 2 || !canApprove) return;
    const sources = checkedIds.filter((id) => id !== mergeTargetId);
    setIsMerging(true);
    try {
      await onMergeTickets(mergeTargetId, sources);
      onSelectTicket(mergeTargetId);
      setCheckedIds([]);
      setMergeTargetId(null);
    } finally {
      setIsMerging(false);
    }
  }

  function handleInsertKb(kbId: string) {
    setSelectedKbId('');
    const article = articles.find((a) => a.id === kbId);
    if (!article) return;
    const snippet = `${article.title} (${article.id}):\n${article.content}`;
    setReplyDraft((prev) => (prev.trim() ? `${prev.trim()}\n\n${snippet}` : snippet));
  }

  function handleInsertCanned(cannedId: string) {
    setSelectedCannedId('');
    const item = cannedResponses.find((c) => c.id === cannedId);
    if (!item) return;
    setReplyDraft((prev) => (prev.trim() ? `${prev.trim()}\n\n${item.body}` : item.body));
  }

  async function handleFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !selectedTicket) return;
    setUploadingFile(true);
    try {
      const base64Data = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file'));
        reader.readAsDataURL(file);
      });
      await onUploadAttachment(selectedTicket.id, {
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64Data,
        file,
      });
    } finally {
      setUploadingFile(false);
    }
  }

  async function handleSendReply(resolveAfter: boolean) {
    if (!selectedTicket || !replyDraft.trim() || (!canEdit && !canCreate)) return;
    const effectiveVisibility = isEmployeeViewer ? 'public' : replyVisibility;
    setSendingReply(true);
    try {
      await onAddComment(selectedTicket.id, effectiveVisibility, replyDraft.trim());
      if (resolveAfter && canEdit) {
        await onUpdateTicket(selectedTicket.id, {
          status: 'resolved',
          lifecycleStatus: 'Resolved',
        });
      }
      setReplyDraft('');
    } finally {
      setSendingReply(false);
    }
  }

  const counts = useMemo(() => {
    const active = tickets.filter(
      (t) => t.status !== 'resolved' && t.status !== 'closed' && t.status !== 'cancelled',
    ).length;
    const open = tickets.filter((t) => t.status === 'open').length;
    const inProgress = tickets.filter((t) => t.status === 'in_progress').length;
    const waiting = tickets.filter((t) => t.status === 'waiting').length;
    const resolved = tickets.filter((t) => t.status === 'resolved' || t.status === 'closed').length;
    return {active, open, inProgress, waiting, resolved, all: tickets.length};
  }, [tickets]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">ITIL Service Desk · Incidents &amp; Requests</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">Service Desk</h1>
          <p className="text-sm text-slate-600 mt-1">
            Incident &amp; request workbench with ITIL lifecycles, escalations, duplicate linking, attachments, and SLA enforcement.
          </p>
        </div>
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                'opslydesk-tickets.csv',
                [
                  'Ticket Number',
                  'ID',
                  'Type',
                  'Category',
                  'Team',
                  'Lifecycle',
                  'Priority',
                  'Subject',
                  'Requester',
                  'Department',
                  'Assignee',
                  'Updated',
                ],
                filteredTickets.map((t) => [
                  t.ticketNumber || t.id,
                  t.id,
                  t.kind,
                  t.category,
                  t.team || t.queue,
                  t.lifecycleStatus || statusLabel(t.status),
                  t.priority,
                  t.subject,
                  t.requesterName,
                  t.department,
                  agents.find((a) => a.id === t.assigneeId)?.name || 'Unassigned',
                  t.updatedAt,
                ]),
              )
            }
            className="ops-btn-secondary"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={onOpenNewTicket}
              className="ops-btn-primary"
            >
              New Ticket
            </button>
          )}
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="surface-elevated rounded-xl p-3.5 space-y-3 bg-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="ops-segmented overflow-x-auto">
            {(
              [
                {key: 'active', label: `Active (${counts.active})`},
                {key: 'open', label: `New / Assigned (${counts.open})`},
                {key: 'in_progress', label: `In Progress (${counts.inProgress})`},
                {key: 'waiting', label: `Pending (${counts.waiting})`},
                {key: 'resolved', label: `Resolved (${counts.resolved})`},
                {key: 'cancelled', label: 'Cancelled'},
                {key: 'all', label: `All (${counts.all})`},
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`ops-segmented-btn ${
                  statusFilter === tab.key ? 'ops-segmented-btn-active' : ''
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative flex-1 lg:max-w-xs">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search INC number, subject, requester..."
              className="ops-input ps-8 py-1.5 text-xs"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-slate-100">
          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value as 'all' | TicketPriority)}
            aria-label="Filter by priority"
            className="ops-select w-auto py-1.5 text-xs"
          >
            <option value="all">All Priorities</option>
            <option value="critical">P1 · Critical</option>
            <option value="high">P2 · High</option>
            <option value="medium">P3 · Medium</option>
            <option value="low">P4 · Low</option>
          </select>

          <select
            value={assigneeFilter}
            onChange={(e) => setAssigneeFilter(e.target.value)}
            aria-label="Filter by assignee"
            className="ops-select w-auto py-1.5 text-xs"
          >
            <option value="all">All Assignees</option>
            <option value="assigned_to_me">Assigned to Me ({activeAgent.name})</option>
            <option value="unassigned">Unassigned</option>
            <option value="watching">Tickets I Watch</option>
            {agents.map((ag) => (
              <option key={ag.id} value={ag.id}>
                Assignee: {ag.name}
              </option>
            ))}
          </select>

          <select
            value={teamFilter}
            onChange={(e) => setTeamFilter(e.target.value)}
            aria-label="Filter by team"
            className="ops-select w-auto py-1.5 text-xs"
          >
            <option value="all">All Teams</option>
            {teams.map((t) => (
              <option key={t} value={t}>
                Team: {t}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="ops-select w-auto py-1.5 text-xs"
          >
            <option value="all">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          {(categoryFilter !== 'all' ||
            teamFilter !== 'all' ||
            assigneeFilter !== 'all' ||
            priorityFilter !== 'all' ||
            search) && (
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setTeamFilter('all');
                setAssigneeFilter('all');
                setPriorityFilter('all');
                setSearch('');
              }}
              className="text-xs font-medium text-blue-700 hover:underline px-2 cursor-pointer"
            >
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Contextual Bulk Action Bar */}
      {checkedIds.length > 0 && canEdit && (
        <div className="bg-[#0B1120] text-white rounded-xl border border-slate-800 shadow-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs font-semibold tabular-nums">
            {checkedIds.length} ticket{checkedIds.length > 1 ? 's' : ''} selected
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              defaultValue=""
              aria-label="Bulk assign"
              onChange={(e) => {
                if (e.target.value === '__unassign') applyBulkPatch({assigneeId: null});
                else if (e.target.value) applyBulkPatch({assigneeId: e.target.value});
                e.target.value = '';
              }}
              className="px-2.5 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-md text-white cursor-pointer"
            >
              <option value="" disabled>
                Bulk Assign...
              </option>
              <option value={activeAgent.id}>Assign to Me ({activeAgent.name})</option>
              {agents
                .filter((a) => a.id !== activeAgent.id)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    Assign to {a.name}
                  </option>
                ))}
              <option value="__unassign">Unassign</option>
            </select>

            <select
              defaultValue=""
              aria-label="Bulk route team"
              onChange={(e) => {
                if (e.target.value) applyBulkPatch({team: e.target.value});
                e.target.value = '';
              }}
              className="px-2.5 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-md text-white cursor-pointer"
            >
              <option value="" disabled>
                Bulk Team...
              </option>
              {teams.map((t) => (
                <option key={t} value={t}>
                  Route to {t}
                </option>
              ))}
            </select>

            <select
              defaultValue=""
              aria-label="Bulk priority"
              onChange={(e) => {
                if (e.target.value) applyBulkPatch({priority: e.target.value as TicketPriority});
                e.target.value = '';
              }}
              className="px-2.5 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-md text-white cursor-pointer"
            >
              <option value="" disabled>
                Bulk Priority...
              </option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>

            <select
              defaultValue=""
              aria-label="Bulk status"
              onChange={(e) => {
                if (e.target.value) applyBulkPatch({status: e.target.value as TicketStatus});
                e.target.value = '';
              }}
              className="px-2.5 py-1.5 text-xs bg-slate-800 border border-slate-700 rounded-md text-white cursor-pointer"
            >
              <option value="" disabled>
                Bulk Status...
              </option>
              <option value="open">New / Assigned</option>
              <option value="in_progress">In Progress</option>
              <option value="waiting">Pending</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
              <option value="cancelled">Cancelled</option>
            </select>

            {checkedIds.length >= 2 && canApprove && (
              <button
                type="button"
                onClick={openMergeConfirmation}
                className="px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-500 rounded-md inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <GitMerge className="w-3.5 h-3.5" />
                Merge
              </button>
            )}
            <button
              type="button"
              onClick={() => setCheckedIds([])}
              className="px-2 py-1.5 text-xs text-slate-300 hover:text-white cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {/* Merge Selector Panel */}
      {mergeTargetId && (
        <div className="surface-elevated border-blue-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white">
          <div className="space-y-1">
            <div className="font-display text-sm font-semibold text-[#0B1120]">
              Merge {checkedIds.length} tickets into one primary thread
            </div>
            <div className="pt-1.5 flex flex-wrap items-center gap-3">
              {checkedIds.map((id) => {
                const t = tickets.find((x) => x.id === id);
                if (!t) return null;
                return (
                  <label key={id} className="inline-flex items-center gap-1.5 text-xs text-slate-800 cursor-pointer">
                    <input
                      type="radio"
                      name="merge-target"
                      checked={mergeTargetId === id}
                      onChange={() => setMergeTargetId(id)}
                    />
                    <span className="font-mono font-medium">{t.ticketNumber || id}</span>
                    <span className="text-slate-500 truncate max-w-[180px]">{t.subject}</span>
                  </label>
                );
              })}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMergeTargetId(null)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmMerge}
              disabled={isMerging}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-md disabled:opacity-50 cursor-pointer"
            >
              {isMerging ? 'Merging...' : 'Confirm Merge'}
            </button>
          </div>
        </div>
      )}

      {/* Main Split View: Ticket Grid + Detail Inspector */}
      <div className={`grid grid-cols-1 ${selectedTicket ? 'xl:grid-cols-12' : ''} gap-5 items-start`}>
        <div
          className={`${
            selectedTicket ? 'xl:col-span-6' : 'w-full'
          } surface-elevated rounded-xl overflow-hidden bg-white`}
        >
          {filteredTickets.length === 0 ? (
            <div className="p-12 text-center">
              <div className="font-display text-sm font-semibold text-[#0B1120]">No matching tickets found</div>
              <p className="text-xs text-slate-500 mt-1">
                Try clearing your filters or log a new internal support ticket.
              </p>
              {canCreate && (
                <button
                  type="button"
                  onClick={onOpenNewTicket}
                  className="mt-4 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
                >
                  Log New Ticket
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead className="ops-table-head">
                  <tr>
                    {canEdit && (
                      <th className="py-2.5 ps-4 pe-2 w-8">
                        <input
                          type="checkbox"
                          aria-label="Select all visible tickets"
                          checked={
                            filteredTickets.length > 0 &&
                            filteredTickets.every((t) => checkedIds.includes(t.id))
                          }
                          onChange={toggleAllVisible}
                          className="rounded border-slate-300 cursor-pointer"
                        />
                      </th>
                    )}
                    <th className="py-2.5 px-3 whitespace-nowrap font-semibold">Ticket #</th>
                    <th className="py-2.5 px-3 font-semibold">Subject &amp; Team</th>
                    {!selectedTicket && (
                      <th className="py-2.5 px-3 whitespace-nowrap font-semibold">Priority / Lifecycle</th>
                    )}
                    {!selectedTicket && (
                      <th className="py-2.5 px-3 whitespace-nowrap font-semibold">Assignee</th>
                    )}
                    <th className="py-2.5 pe-4 ps-3 text-end whitespace-nowrap font-semibold">SLA Clock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredTickets.map((ticket) => {
                    const policy = slaPolicies.find((p) => p.priority === ticket.priority);
                    const sla = computeSlaInfo(ticket, policy);
                    const assignee = agents.find((a) => a.id === ticket.assigneeId);
                    const isSelected = selectedTicket?.id === ticket.id;
                    return (
                      <tr
                        key={ticket.id}
                        onClick={() => onSelectTicket(ticket.id)}
                        className={`transition-colors cursor-pointer ${
                          isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                        }`}
                      >
                        {canEdit && (
                          <td
                            className="py-3 ps-4 pe-2 align-top"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              aria-label={`Select ${ticket.id}`}
                              checked={checkedIds.includes(ticket.id)}
                              onChange={() => toggleChecked(ticket.id)}
                              className="mt-0.5 rounded border-slate-300 cursor-pointer"
                            />
                          </td>
                        )}
                        <td className="py-3 px-3 align-top font-mono text-xs font-medium text-slate-700 tabular-nums whitespace-nowrap">
                          <div>{ticket.ticketNumber || ticket.id}</div>
                          {ticket.escalated && (
                            <div className="text-[10px] font-semibold text-red-700">
                              TIER {ticket.escalationLevel || 1} ESC
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-top max-w-sm">
                          <div className="font-medium text-slate-900 leading-snug line-clamp-1">
                            {ticket.subject}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 truncate">
                            {ticket.team || ticket.queue} · {ticket.category} · {ticket.requesterName} ·{' '}
                            {formatRelativeTime(ticket.updatedAt)}
                            {ticket.mergedIntoId ? ` · Merged into ${ticket.mergedIntoId}` : ''}
                          </div>
                        </td>
                        {!selectedTicket && (
                          <td className="py-3 px-3 align-top whitespace-nowrap text-xs">
                            <span
                              className={
                                ticket.priority === 'critical'
                                  ? 'font-semibold text-red-700'
                                  : ticket.priority === 'high'
                                    ? 'font-medium text-amber-700'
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
                        )}
                        {!selectedTicket && (
                          <td className="py-3 px-3 align-top whitespace-nowrap">
                            {assignee ? (
                              <div className="flex items-center gap-2 text-xs text-slate-700">
                                <AgentAvatar name={assignee.name} src={assignee.avatar} size="xs" />
                                <span>{assignee.name}</span>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">Unassigned</span>
                            )}
                          </td>
                        )}
                        <td className="py-3 pe-4 ps-3 align-top text-end whitespace-nowrap">
                          <span
                            className={`inline-flex items-center justify-end gap-1 text-xs font-mono tabular-nums ${
                              sla.state === 'breached'
                                ? 'text-red-700 font-semibold'
                                : sla.state === 'at_risk'
                                  ? 'text-amber-700 font-medium'
                                  : sla.state === 'paused' || sla.state === 'met'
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

        {/* Ticket Detail & Thread Inspector */}
        {selectedTicket && (
          <div className="xl:col-span-6 surface-elevated rounded-xl overflow-hidden bg-white">
            {/* Inspector Header */}
            <div className="px-5 py-4 border-b border-slate-200 flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-[#0B1120]">
                    {selectedTicket.ticketNumber || selectedTicket.id}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{kindLabel(selectedTicket.kind)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedTicket.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>via {selectedTicket.channel}</span>
                  {selectedTicket.escalated && (
                    <span className="font-mono font-semibold text-red-700">
                      · Escalated Tier {selectedTicket.escalationLevel || 1}
                    </span>
                  )}
                </div>
                <h2 className="font-display text-base font-bold text-[#0B1120] mt-1 leading-snug">
                  {selectedTicket.subject}
                </h2>
                <div className="text-xs text-slate-600 mt-1">
                  Requester: <span className="font-medium text-[#0B1120]">{selectedTicket.requesterName}</span>{' '}
                  ({selectedTicket.requesterEmail}) · {selectedTicket.department}
                </div>
                {selectedSla && (
                  <div className="mt-2 text-xs text-slate-600 font-mono">
                    SLA Flag: <span className="font-semibold uppercase text-[#0B1120]">{selectedTicket.slaFlag.replace('_', ' ')}</span> ·{' '}
                    <span className="font-medium text-[#0B1120]">{selectedSla.countdown}</span> · {selectedSla.calendarName}
                  </div>
                )}
                {((selectedTicket.linkedIncidentIds && selectedTicket.linkedIncidentIds.length > 0) ||
                  selectedTicket.duplicateOfId) && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                    {selectedTicket.duplicateOfId && (
                      <span className="font-mono text-amber-700 font-medium">
                        Duplicate of {selectedTicket.duplicateOfId}
                      </span>
                    )}
                    {selectedTicket.linkedIncidentIds?.map((lid) => (
                      <button
                        key={lid}
                        type="button"
                        onClick={() => onSelectTicket(lid)}
                        className="font-mono text-blue-700 hover:underline cursor-pointer"
                      >
                        Linked: {lid}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => onSelectTicket(null)}
                className="p-1.5 text-slate-400 hover:text-[#0B1120] rounded-md cursor-pointer shrink-0"
                aria-label="Close ticket detail"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Incident Actions Bar: Escalate, Reopen, Link Related / Duplicate */}
            <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-2">
              {canEdit && onEscalateTicket && (
                <button
                  type="button"
                  onClick={() => {
                    setEscalateTeam(selectedTicket.team || teams[0] || '');
                    setShowEscalateBox((s) => !s);
                    setShowReopenBox(false);
                    setShowLinkBox(false);
                  }}
                  className="px-2.5 py-1 text-xs font-medium text-amber-800 bg-white border border-amber-300 rounded-md hover:bg-amber-50 inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  Escalate Incident
                </button>
              )}

              {(selectedTicket.status === 'resolved' || selectedTicket.status === 'closed') &&
                canCreate &&
                onReopenTicket && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowReopenBox((s) => !s);
                      setShowEscalateBox(false);
                      setShowLinkBox(false);
                    }}
                    className="px-2.5 py-1 text-xs font-medium text-blue-700 bg-white border border-blue-300 rounded-md hover:bg-blue-50 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reopen (14d Policy)
                  </button>
                )}

              {canEdit && onLinkTickets && (
                <button
                  type="button"
                  onClick={() => {
                    setShowLinkBox((s) => !s);
                    setShowEscalateBox(false);
                    setShowReopenBox(false);
                  }}
                  className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5" />
                  Link / Mark Duplicate
                </button>
              )}
            </div>

            {showEscalateBox && onEscalateTicket && (
              <div className="px-5 py-3 bg-amber-50/70 border-b border-amber-200 space-y-2 text-xs">
                <div className="font-semibold text-amber-900">Escalate Incident</div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={escalateTeam}
                    onChange={(e) => setEscalateTeam(e.target.value)}
                    className="px-2.5 py-1.5 bg-white border border-amber-300 rounded-md text-[#0B1120]"
                  >
                    {teams.map((tm) => (
                      <option key={tm} value={tm}>
                        Route to: {tm}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={escalateReason}
                    onChange={(e) => setEscalateReason(e.target.value)}
                    placeholder="Reason for escalation..."
                    className="flex-1 min-w-[180px] px-2.5 py-1.5 bg-white border border-amber-300 rounded-md text-[#0B1120]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await onEscalateTicket(
                        selectedTicket.id,
                        escalateReason.trim() || 'Tier escalation requested',
                        escalateTeam || undefined,
                      );
                      setEscalateReason('');
                      setShowEscalateBox(false);
                    }}
                    className="px-3 py-1.5 font-semibold text-white bg-amber-700 rounded-md hover:bg-amber-800 cursor-pointer"
                  >
                    Confirm Escalation
                  </button>
                </div>
              </div>
            )}

            {showReopenBox && onReopenTicket && (
              <div className="px-5 py-3 bg-blue-50/70 border-b border-blue-200 space-y-2 text-xs">
                <div className="font-semibold text-blue-900">Reopen Resolved/Closed Incident</div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={reopenReason}
                    onChange={(e) => setReopenReason(e.target.value)}
                    placeholder="Reason issue recurred..."
                    className="flex-1 min-w-[200px] px-2.5 py-1.5 bg-white border border-blue-300 rounded-md text-[#0B1120]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await onReopenTicket(
                        selectedTicket.id,
                        reopenReason.trim() || 'Issue recurred after resolution',
                      );
                      setReopenReason('');
                      setShowReopenBox(false);
                    }}
                    className="px-3 py-1.5 font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
                  >
                    Reopen Ticket
                  </button>
                </div>
              </div>
            )}

            {showLinkBox && onLinkTickets && (
              <div className="px-5 py-3 bg-slate-100/80 border-b border-slate-200 space-y-2 text-xs">
                <div className="font-semibold text-[#0B1120]">Link Related or Duplicate Incident</div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={linkTargetId}
                    onChange={(e) => setLinkTargetId(e.target.value)}
                    className="flex-1 min-w-[200px] px-2.5 py-1.5 bg-white border border-slate-300 rounded-md text-[#0B1120]"
                  >
                    <option value="">Select incident...</option>
                    {tickets
                      .filter((t) => t.id !== selectedTicket.id)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.ticketNumber || t.id} — {t.subject}
                        </option>
                      ))}
                  </select>
                  <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={linkAsDuplicate}
                      onChange={(e) => setLinkAsDuplicate(e.target.checked)}
                    />
                    Mark as duplicate
                  </label>
                  <button
                    type="button"
                    disabled={!linkTargetId}
                    onClick={async () => {
                      if (!linkTargetId) return;
                      await onLinkTickets(selectedTicket.id, linkTargetId, linkAsDuplicate);
                      setLinkTargetId('');
                      setLinkAsDuplicate(false);
                      setShowLinkBox(false);
                    }}
                    className="px-3 py-1.5 font-semibold text-white bg-[#0B1120] rounded-md disabled:opacity-50 cursor-pointer"
                  >
                    Save Link
                  </button>
                </div>
              </div>
            )}

            {/* Editable Properties Grid */}
            <div className="px-5 py-3.5 bg-slate-50/90 border-b border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">ITIL Lifecycle</label>
                <select
                  disabled={!canEdit}
                  value={
                    selectedTicket.lifecycleStatus ||
                    ticketStatusToLifecycle(selectedTicket.status, selectedTicket.assigneeId)
                  }
                  onChange={(e) => {
                    const lifecycle = e.target.value as IncidentLifecycleStatus;
                    onUpdateTicket(selectedTicket.id, {
                      lifecycleStatus: lifecycle,
                      status: lifecycleToTicketStatus(lifecycle),
                    });
                  }}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300/90 rounded-md text-[#0B1120] disabled:opacity-60"
                >
                  {LIFECYCLE_OPTIONS.map((lc) => (
                    <option key={lc} value={lc}>
                      {lc}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Priority</label>
                <select
                  disabled={!canEdit}
                  value={selectedTicket.priority}
                  onChange={(e) =>
                    onUpdateTicket(selectedTicket.id, {priority: e.target.value as TicketPriority})
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300/90 rounded-md text-[#0B1120] disabled:opacity-60"
                >
                  <option value="critical">P1 · Critical</option>
                  <option value="high">P2 · High</option>
                  <option value="medium">P3 · Medium</option>
                  <option value="low">P4 · Low</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Assignee</label>
                <select
                  disabled={!canEdit}
                  value={selectedTicket.assigneeId || ''}
                  onChange={(e) =>
                    onUpdateTicket(selectedTicket.id, {assigneeId: e.target.value || null})
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300/90 rounded-md text-[#0B1120] disabled:opacity-60"
                >
                  <option value="">Unassigned</option>
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Team</label>
                <select
                  disabled={!canEdit}
                  value={selectedTicket.team || selectedTicket.queue}
                  onChange={(e) =>
                    onUpdateTicket(selectedTicket.id, {team: e.target.value, queue: e.target.value})
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300/90 rounded-md text-[#0B1120] disabled:opacity-60"
                >
                  {teams.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Category</label>
                <select
                  disabled={!canEdit}
                  value={selectedTicket.category}
                  onChange={(e) => onUpdateTicket(selectedTicket.id, {category: e.target.value})}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300/90 rounded-md text-[#0B1120] disabled:opacity-60"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">Linked Asset</label>
                <select
                  disabled={!canEdit}
                  value={selectedTicket.assetId || ''}
                  onChange={(e) =>
                    onUpdateTicket(selectedTicket.id, {assetId: e.target.value || null})
                  }
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300/90 rounded-md text-[#0B1120] disabled:opacity-60"
                >
                  <option value="">None</option>
                  {assets.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.assetCode || asset.id} · {asset.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Watchers & File Attachments Bar */}
            <div className="px-5 py-3 border-b border-slate-200 space-y-2.5 text-xs">
              {!isEmployeeViewer && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                      <Eye className="w-3.5 h-3.5 text-slate-400" />
                      Watchers:
                    </span>
                    {selectedTicket.watchers.length === 0 ? (
                      <span className="text-slate-400">None</span>
                    ) : (
                      selectedTicket.watchers.map((wId, idx) => {
                        const ag = agents.find((a) => a.id === wId);
                        if (!ag) return null;
                        return (
                          <span
                            key={wId}
                            className="inline-flex items-center gap-1 text-[#0B1120] font-medium"
                          >
                            {idx > 0 && <span className="text-slate-300 me-1">·</span>}
                            <span>{ag.name}</span>
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() => onToggleWatcher(selectedTicket.id, wId, 'remove')}
                                className="text-slate-400 hover:text-red-700 cursor-pointer"
                                aria-label={`Remove watcher ${ag.name}`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </span>
                        );
                      })
                    )}
                  </div>

                  {canEdit && (
                    <select
                      value=""
                      aria-label="Add watcher"
                      onChange={(e) => {
                        if (e.target.value) {
                          onToggleWatcher(selectedTicket.id, e.target.value, 'add');
                        }
                      }}
                      className="px-2.5 py-1 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120]"
                    >
                      <option value="">+ Add watcher...</option>
                      {agents
                        .filter((a) => !selectedTicket.watchers.includes(a.id))
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="inline-flex items-center gap-1 font-medium text-slate-600">
                    <Paperclip className="w-3.5 h-3.5 text-slate-400" />
                    Attachments ({selectedTicket.attachments.length}):
                  </span>
                  {selectedTicket.attachments.length === 0 ? (
                    <span className="text-slate-400">No files attached</span>
                  ) : (
                    selectedTicket.attachments.map((att) => (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => onDownloadAttachment(att.id, att.fileName)}
                        className="inline-flex items-center gap-1.5 text-blue-700 font-medium hover:underline cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span>{att.fileName}</span>
                        <span className="font-mono text-[10px] text-slate-500">
                          ({Math.max(1, Math.round(att.sizeBytes / 1024))} KB)
                        </span>
                      </button>
                    ))
                  )}
                </div>

                {(canEdit || canCreate) && (
                  <>
                    <input
                      ref={fileInputRef}
                      type="file"
                      onChange={handleFileSelected}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploadingFile}
                      onClick={() => fileInputRef.current?.click()}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300/90 rounded-md hover:bg-slate-50 shadow-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Paperclip className="w-3 h-3" />
                      {uploadingFile ? 'Uploading...' : 'Attach File'}
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Thread vs Per-Ticket Activity Timeline Tabs */}
            <div className="px-5 pt-3 border-b border-slate-100 flex items-center gap-4 text-xs">
              <button
                type="button"
                onClick={() => setInspectorTab('thread')}
                className={`pb-2.5 font-semibold border-b-2 transition-colors cursor-pointer ${
                  inspectorTab === 'thread'
                    ? 'border-blue-700 text-[#0B1120]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Conversation Thread ({visibleComments.length})
              </button>
              <button
                type="button"
                onClick={() => setInspectorTab('timeline')}
                className={`pb-2.5 font-semibold border-b-2 transition-colors cursor-pointer ${
                  inspectorTab === 'timeline'
                    ? 'border-blue-700 text-[#0B1120]'
                    : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                Activity Timeline ({unifiedTimeline.length})
              </button>
            </div>

            {inspectorTab === 'thread' ? (
              <>
                <div className="p-5 space-y-4 max-h-[340px] overflow-y-auto">
                  <div className="pb-4 border-b border-slate-100">
                    <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
                      <span className="font-semibold text-[#0B1120]">
                        {selectedTicket.requesterName} · Initial Request
                      </span>
                      <span className="font-mono tabular-nums">
                        {formatRelativeTime(selectedTicket.createdAt)}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                      {selectedTicket.description}
                    </p>
                  </div>

                  {visibleComments.length === 0 ? (
                    <div className="text-xs text-slate-400 py-2">
                      No replies logged yet.
                    </div>
                  ) : (
                    visibleComments.map((comment) => {
                      if (comment.authorRole === 'system') {
                        return (
                          <div
                            key={comment.id}
                            className="py-1.5 px-3 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex items-center justify-between gap-2"
                          >
                            <span>
                              <span className="font-medium text-slate-700">{comment.authorName}:</span>{' '}
                              {comment.body}
                            </span>
                            <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                              {formatRelativeTime(comment.createdAt)}
                            </span>
                          </div>
                        );
                      }

                      const isInternal = comment.visibility === 'internal';
                      return (
                        <div
                          key={comment.id}
                          className={`p-3.5 rounded-lg border ${
                            isInternal
                              ? 'bg-amber-50/60 border-amber-200/90'
                              : 'bg-white border-slate-200/90 shadow-xs'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 mb-2">
                            <div className="flex items-center gap-2">
                              <AgentAvatar
                                name={comment.authorName}
                                src={comment.authorAvatar}
                                size="xs"
                              />
                              <span className="text-xs font-semibold text-[#0B1120]">
                                {comment.authorName}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                · {isInternal ? 'Internal Agent Note' : 'Public Reply'}
                              </span>
                            </div>
                            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                              {formatRelativeTime(comment.createdAt)}
                            </span>
                          </div>
                          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                            {comment.body}
                          </p>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Reply Composer */}
                <div className="p-4 border-t border-slate-200 bg-slate-50/70 space-y-3">
                  {!canEdit && !canCreate ? (
                    <div className="text-xs text-slate-500 py-1">
                      Read-only role ({activeAgent.role}) cannot modify or reply to tickets.
                    </div>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="ops-segmented">
                          <button
                            type="button"
                            onClick={() => setReplyVisibility('public')}
                            className={`ops-segmented-btn inline-flex items-center gap-1.5 ${
                              replyVisibility === 'public' || isEmployeeViewer
                                ? 'ops-segmented-btn-active'
                                : ''
                            }`}
                          >
                            <MessageSquare className="w-3 h-3" />
                            Public Reply
                          </button>
                          {!isEmployeeViewer && canEdit && (
                            <button
                              type="button"
                              onClick={() => setReplyVisibility('internal')}
                              className={`ops-segmented-btn inline-flex items-center gap-1.5 ${
                                replyVisibility === 'internal' ? 'ops-segmented-btn-active' : ''
                              }`}
                            >
                              <Lock className="w-3 h-3" />
                              Internal Note
                            </button>
                          )}
                        </div>

                        {!isEmployeeViewer && (
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1">
                              <Zap className="w-3.5 h-3.5 text-slate-400" />
                              <select
                                value={selectedCannedId}
                                onChange={(e) => handleInsertCanned(e.target.value)}
                                aria-label="Insert Canned Response"
                                className="ops-select w-auto py-1 text-xs max-w-[175px] bg-white"
                              >
                                <option value="">Canned Response...</option>
                                {cannedResponses.map((c) => (
                                  <option key={c.id} value={c.id}>
                                    {c.title}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="flex items-center gap-1">
                              <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                              <select
                                value={selectedKbId}
                                onChange={(e) => handleInsertKb(e.target.value)}
                                aria-label="Insert Knowledge Base Article"
                                className="ops-select w-auto py-1 text-xs max-w-[175px] bg-white"
                              >
                                <option value="">Insert KB Runbook...</option>
                                {articles.map((art) => (
                                  <option key={art.id} value={art.id}>
                                    {art.id} — {art.title}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        )}
                      </div>

                      <textarea
                        rows={3}
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder={
                          !isEmployeeViewer && replyVisibility === 'internal'
                            ? `Add an internal note as ${activeAgent.name} (hidden from requester)...`
                            : `Write a response...`
                        }
                        className="ops-textarea bg-white"
                      />

                      <div className="flex items-center justify-between gap-2">
                        <div className="text-xs text-slate-500">
                          Responding as <span className="font-medium text-[#0B1120]">{activeAgent.name}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          {canEdit && selectedTicket.status !== 'resolved' && (
                            <button
                              type="button"
                              disabled={sendingReply || !replyDraft.trim()}
                              onClick={() => handleSendReply(true)}
                              className="ops-btn-secondary py-1.5"
                            >
                              Send &amp; Resolve
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={sendingReply || !replyDraft.trim()}
                            onClick={() => handleSendReply(false)}
                            className="ops-btn-primary py-1.5"
                          >
                            <Send className="w-3.5 h-3.5" />
                            {!isEmployeeViewer && replyVisibility === 'internal'
                              ? 'Post Note'
                              : 'Send Reply'}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {(selectedTicket.status === 'resolved' || selectedTicket.status === 'closed') && (
                  <div className="px-5 py-4 border-t border-slate-200 bg-white space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0B1120] inline-flex items-center gap-1.5">
                        <Star className="w-3.5 h-3.5 text-amber-600" />
                        Resolution Satisfaction (CSAT)
                      </span>
                      {selectedTicket.csat && (
                        <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                          {selectedTicket.csat.score} / 5 recorded
                        </span>
                      )}
                    </div>

                    {selectedTicket.csat ? (
                      <div className="text-slate-600">
                        Rated by <strong>{selectedTicket.csat.submittedBy}</strong>{' '}
                        <span className="font-mono text-slate-400">
                          · {formatRelativeTime(selectedTicket.csat.submittedAt)}
                        </span>
                        {selectedTicket.csat.note ? (
                          <div className="mt-1 italic text-slate-700">
                            &ldquo;{selectedTicket.csat.note}&rdquo;
                          </div>
                        ) : null}
                      </div>
                    ) : canCreate ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <div className="inline-flex items-center divide-x divide-slate-200 border border-slate-300/90 rounded-md overflow-hidden">
                            {([1, 2, 3, 4, 5] as const).map((score) => (
                              <button
                                key={score}
                                type="button"
                                onClick={() => setCsatScore(score)}
                                className={`px-2.5 py-1 font-mono text-xs cursor-pointer transition-colors ${
                                  csatScore === score
                                    ? 'bg-[#0B1120] text-white font-semibold'
                                    : 'bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {score} ★
                              </button>
                            ))}
                          </div>
                          <input
                            type="text"
                            value={csatNote}
                            onChange={(e) => setCsatNote(e.target.value)}
                            placeholder="Optional resolution note..."
                            className="flex-1 min-w-[160px] px-2.5 py-1 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120]"
                          />
                          <button
                            type="button"
                            disabled={savingCsat}
                            onClick={async () => {
                              setSavingCsat(true);
                              try {
                                await onSubmitCsat(selectedTicket.id, csatScore, csatNote);
                                setCsatNote('');
                              } finally {
                                setSavingCsat(false);
                              }
                            }}
                            className="px-3 py-1 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
                          >
                            {savingCsat ? 'Saving...' : 'Submit Rating'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="text-slate-500">No feedback recorded yet.</div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="p-5 space-y-2.5 max-h-[480px] overflow-y-auto">
                {unifiedTimeline.map((entry) => (
                  <div
                    key={entry.id}
                    className="py-2.5 px-3.5 border border-slate-200/90 rounded-lg bg-slate-50/50 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-slate-500">
                      <span className="font-mono font-semibold text-[#0B1120]">{entry.badge}</span>
                      <span className="font-mono tabular-nums">
                        {formatRelativeTime(entry.timestamp)}
                      </span>
                    </div>
                    <div className="text-slate-700">{entry.summary}</div>
                    <div className="text-slate-500">Actor: {entry.actor}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
