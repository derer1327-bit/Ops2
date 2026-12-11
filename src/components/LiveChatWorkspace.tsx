import {ArrowRight, BookOpen, CheckCircle2, MessageCircle, Plus, Send} from 'lucide-react';
import {useMemo, useState} from 'react';
import {formatRelativeTime} from '../lib/opslyFormat';
import type {
  Agent,
  ChatThread,
  KnowledgeArticle,
  TicketKind,
  TicketPriority,
} from '../types/opsly';
import {AgentAvatar} from './AgentAvatar';

interface LiveChatWorkspaceProps {
  threads: ChatThread[];
  agents: Agent[];
  articles: KnowledgeArticle[];
  activeAgent: Agent;
  canCreate: boolean;
  canEdit: boolean;
  canCreateTicket: boolean;
  wsConnected: boolean;
  onStartThread: (payload: {
    participantName: string;
    participantEmail: string;
    department: string;
    topic: string;
    initialMessage: string;
  }) => Promise<string>;
  onSendMessage: (threadId: string, body: string, senderRole?: 'agent' | 'employee') => Promise<void>;
  onConvertToTicket: (
    threadId: string,
    opts: {kind: TicketKind; priority: TicketPriority; assigneeId: string | null},
  ) => Promise<void>;
  onResolveThread: (threadId: string, status: 'active' | 'resolved') => Promise<void>;
  onOpenTicket: (ticketId: string) => void;
}

export function LiveChatWorkspace({
  threads,
  articles,
  activeAgent,
  canCreate,
  canEdit,
  canCreateTicket,
  wsConnected,
  onStartThread,
  onSendMessage,
  onConvertToTicket,
  onResolveThread,
  onOpenTicket,
}: LiveChatWorkspaceProps) {
  const [filter, setFilter] = useState<'active' | 'resolved' | 'all'>('active');
  const [selectedId, setSelectedId] = useState<string | null>(threads[0]?.id ?? null);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [composerRole, setComposerRole] = useState<'agent' | 'employee'>('agent');

  const [newName, setNewName] = useState('');
  const [newDept, setNewDept] = useState('Engineering');
  const [newTopic, setNewTopic] = useState('');
  const [newMessage, setNewMessage] = useState('');

  const filtered = useMemo(() => {
    return threads.filter((t) => (filter === 'all' ? true : t.status === filter));
  }, [threads, filter]);

  const selected = useMemo(
    () => threads.find((t) => t.id === selectedId) || filtered[0] || null,
    [threads, selectedId, filtered],
  );

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !draft.trim() || !canEdit) return;
    setSending(true);
    try {
      await onSendMessage(selected.id, draft.trim(), composerRole);
      setDraft('');
    } finally {
      setSending(false);
    }
  }

  async function handleStartChat(e: React.FormEvent) {
    e.preventDefault();
    if (!newTopic.trim() || !newMessage.trim()) return;
    const id = await onStartThread({
      participantName: newName.trim() || 'Alex Mercer',
      participantEmail: 'employee@company.internal',
      department: newDept.trim() || 'Operations',
      topic: newTopic.trim(),
      initialMessage: newMessage.trim(),
    });
    if (id) setSelectedId(id);
    setNewName('');
    setNewTopic('');
    setNewMessage('');
    setShowNew(false);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Realtime Support · WebSocket</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">Live Chat Desk</h1>
          <p className="text-sm text-slate-600 mt-1">
            Real-time employee support messaging ·{' '}
            <span className="font-mono text-xs text-slate-500">
              {wsConnected ? 'WebSocket synced' : 'Reconnecting'}
            </span>
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="ops-segmented">
            {(['active', 'resolved', 'all'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`ops-segmented-btn capitalize ${
                  filter === tab ? 'ops-segmented-btn-active' : ''
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowNew((p) => !p)}
              className="ops-btn-dark"
            >
              <Plus className="w-3.5 h-3.5" />
              New Chat
            </button>
          )}
        </div>
      </div>

      {showNew && canCreate && (
        <form
          onSubmit={handleStartChat}
          className="surface-elevated rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#0B1120]">Open Live Support Session</h2>
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="text-xs text-slate-500 hover:text-[#0B1120] cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Employee Name
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Alex Mercer"
                className="w-full px-3 py-2 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 transition-colors"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Department
              </label>
              <input
                type="text"
                value={newDept}
                onChange={(e) => setNewDept(e.target.value)}
                placeholder="Engineering"
                className="w-full px-3 py-2 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 transition-colors"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Topic</label>
              <input
                type="text"
                value={newTopic}
                onChange={(e) => setNewTopic(e.target.value)}
                placeholder="VPN certificate prompt"
                required
                className="w-full px-3 py-2 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 transition-colors"
              />
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Initial Message
            </label>
            <textarea
              rows={2}
              value={newMessage}
              onChange={(e) => setNewMessage(e.target.value)}
              placeholder="Describe the issue..."
              required
              className="w-full px-3 py-2 text-sm bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 transition-colors"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="px-3.5 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
            >
              Start Session
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Chat Queue */}
        <div className="lg:col-span-4 surface-elevated rounded-xl divide-y divide-slate-100 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No live chat threads in this view.
            </div>
          ) : (
            filtered.map((thread) => {
              const lastMsg = thread.messages[thread.messages.length - 1];
              const isSelected = selected?.id === thread.id;
              return (
                <button
                  key={thread.id}
                  type="button"
                  onClick={() => setSelectedId(thread.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer block ${
                    isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span className="font-mono font-medium text-[#0B1120]">{thread.id}</span>
                    <span className="font-mono tabular-nums">{formatRelativeTime(thread.updatedAt)}</span>
                  </div>
                  <div className="text-sm font-semibold text-[#0B1120] mt-1">{thread.participantName}</div>
                  <div className="text-xs text-slate-600 truncate">{thread.topic}</div>
                  {lastMsg && (
                    <div className="text-xs text-slate-400 mt-1.5 line-clamp-1">
                      {lastMsg.senderName}: {lastMsg.body}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Active Conversation */}
        <div className="lg:col-span-8 surface-elevated rounded-xl overflow-hidden">
          {!selected ? (
            <div className="p-12 text-center text-sm text-slate-500">
              <MessageCircle className="w-6 h-6 mx-auto text-slate-300 mb-2" />
              Select a live chat session to respond.
            </div>
          ) : (
            <div className="flex flex-col h-[580px]">
              <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-slate-800">{selected.id}</span>
                    <span>·</span>
                    <span>{selected.department}</span>
                    <span>·</span>
                    <span className="capitalize">{selected.status}</span>
                  </div>
                  <h2 className="font-display text-base font-bold text-[#0B1120] mt-0.5">
                    {selected.participantName} — {selected.topic}
                  </h2>
                </div>

                <div className="flex items-center gap-2">
                  {selected.linkedTicketId ? (
                    <button
                      type="button"
                      onClick={() => onOpenTicket(selected.linkedTicketId!)}
                      className="px-3 py-1.5 text-xs font-medium text-blue-700 bg-blue-50 border border-blue-200 rounded-md hover:bg-blue-100 inline-flex items-center gap-1 cursor-pointer"
                    >
                      Ticket {selected.linkedTicketId}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    canCreateTicket && (
                      <button
                        type="button"
                        onClick={() =>
                          onConvertToTicket(selected.id, {
                            kind: 'incident',
                            priority: 'medium',
                            assigneeId: activeAgent.id,
                          })
                        }
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300/90 rounded-md hover:bg-slate-50 shadow-xs whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Escalate to Ticket
                      </button>
                    )
                  )}

                  {canEdit && selected.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => onResolveThread(selected.id, 'resolved')}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B1120] rounded-md hover:bg-slate-800 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      End Chat
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-3.5 bg-slate-50/50">
                {selected.messages.map((msg) => {
                  if (msg.senderRole === 'system') {
                    return (
                      <div key={msg.id} className="text-center text-xs text-slate-500 py-1 font-mono">
                        {msg.body} · {formatRelativeTime(msg.createdAt)}
                      </div>
                    );
                  }
                  const isAgent = msg.senderRole === 'agent';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isAgent ? 'items-end' : 'items-start'}`}
                    >
                      <div className="flex items-center gap-2 text-[11px] text-slate-500 mb-1">
                        {isAgent && msg.senderAvatar && (
                          <AgentAvatar name={msg.senderName} src={msg.senderAvatar} size="xs" />
                        )}
                        <span className="font-medium text-slate-700">{msg.senderName}</span>
                        <span className="font-mono tabular-nums">
                          {formatRelativeTime(msg.createdAt)}
                        </span>
                      </div>
                      <div
                        className={`max-w-lg px-4 py-2.5 rounded-lg text-sm leading-relaxed border shadow-xs ${
                          isAgent
                            ? 'bg-[#0B1120] text-white border-[#0B1120]'
                            : 'bg-white text-[#0B1120] border-slate-200/90'
                        }`}
                      >
                        {msg.body}
                      </div>
                    </div>
                  );
                })}
              </div>

              <form onSubmit={handleSend} className="p-4 border-t border-slate-200 bg-white space-y-2.5">
                {!canEdit ? (
                  <div className="text-xs text-slate-500 py-2">
                    Your role ({activeAgent.role}) has read-only access to Live Chat.
                  </div>
                ) : (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="ops-segmented">
                        <button
                          type="button"
                          onClick={() => setComposerRole('agent')}
                          className={`ops-segmented-btn ${
                            composerRole === 'agent' ? 'ops-segmented-btn-active' : ''
                          }`}
                        >
                          Operator Reply
                        </button>
                        <button
                          type="button"
                          onClick={() => setComposerRole('employee')}
                          className={`ops-segmented-btn ${
                            composerRole === 'employee' ? 'ops-segmented-btn-active' : ''
                          }`}
                        >
                          Requester Channel
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-slate-400" />
                        <select
                          value=""
                          onChange={(e) => {
                            const art = articles.find((a) => a.id === e.target.value);
                            if (art) {
                              setDraft((prev) =>
                                prev.trim() ? `${prev.trim()}\n${art.summary}` : `${art.title}: ${art.summary}`,
                              );
                            }
                          }}
                          className="ops-select w-auto py-1 text-xs max-w-[190px]"
                        >
                          <option value="">Insert KB Snippet...</option>
                          {articles.map((art) => (
                            <option key={art.id} value={art.id}>
                              {art.id} — {art.title}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={draft}
                        onChange={(e) => setDraft(e.target.value)}
                        placeholder={
                          composerRole === 'employee'
                            ? `Post message as ${selected.participantName}...`
                            : `Reply in live chat as ${activeAgent.name}...`
                        }
                        className="ops-input flex-1"
                      />
                      <button
                        type="submit"
                        disabled={sending || !draft.trim()}
                        className="ops-btn-primary px-4 py-2.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Send
                      </button>
                    </div>
                  </>
                )}
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
