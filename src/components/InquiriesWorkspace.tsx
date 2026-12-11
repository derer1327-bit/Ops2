import {ArrowRight, Archive, CheckCircle2, Mail, Plus, Search, Send} from 'lucide-react';
import {useMemo, useState} from 'react';
import {formatRelativeTime} from '../lib/opslyFormat';
import type {Agent, TicketKind, TicketPriority, UserInquiry} from '../types/opsly';

interface InquiriesWorkspaceProps {
  inquiries: UserInquiry[];
  agents: Agent[];
  activeAgent: Agent;
  onCreateInquiry: (payload: {
    senderName: string;
    senderEmail: string;
    department: string;
    channel: 'Web Portal' | 'Slack Bridge' | 'Email Intake';
    subject: string;
    message: string;
  }) => Promise<void>;
  onReplyInquiry: (id: string, reply: string) => Promise<void>;
  onConvertInquiry: (
    id: string,
    options: {kind: TicketKind; priority: TicketPriority; assigneeId: string | null},
  ) => Promise<string>;
  onUpdateInquiryState: (id: string, triageState: UserInquiry['triageState']) => Promise<void>;
  onOpenTicket: (ticketId: string) => void;
}

export function InquiriesWorkspace({
  inquiries,
  agents,
  onCreateInquiry,
  onReplyInquiry,
  onConvertInquiry,
  onUpdateInquiryState,
  onOpenTicket,
}: InquiriesWorkspaceProps) {
  const [filter, setFilter] = useState<'all' | UserInquiry['triageState']>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(inquiries[0]?.id ?? null);
  const [showNewForm, setShowNewForm] = useState(false);

  // Quick reply state
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // Convert state
  const [convertKind, setConvertKind] = useState<TicketKind>('request');
  const [convertPriority, setConvertPriority] = useState<TicketPriority>('medium');
  const [convertAssignee, setConvertAssignee] = useState<string>('');
  const [converting, setConverting] = useState(false);

  // New inquiry form state
  const [newSender, setNewSender] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDept, setNewDept] = useState('Operations');
  const [newChannel, setNewChannel] = useState<'Web Portal' | 'Slack Bridge' | 'Email Intake'>('Web Portal');
  const [newSubject, setNewSubject] = useState('');
  const [newMessage, setNewMessage] = useState('');
  const [submittingNew, setSubmittingNew] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inquiries.filter((i) => {
      if (filter !== 'all' && i.triageState !== filter) return false;
      if (!q) return true;
      return (
        i.id.toLowerCase().includes(q) ||
        i.subject.toLowerCase().includes(q) ||
        i.senderName.toLowerCase().includes(q) ||
        i.department.toLowerCase().includes(q)
      );
    });
  }, [inquiries, filter, search]);

  const selected = useMemo(
    () => inquiries.find((i) => i.id === selectedId) || filtered[0] || null,
    [inquiries, selectedId, filtered],
  );

  async function handleQuickReply(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !replyText.trim()) return;
    setSendingReply(true);
    try {
      await onReplyInquiry(selected.id, replyText.trim());
      setReplyText('');
    } finally {
      setSendingReply(false);
    }
  }

  async function handleConvert() {
    if (!selected) return;
    setConverting(true);
    try {
      const ticketId = await onConvertInquiry(selected.id, {
        kind: convertKind,
        priority: convertPriority,
        assigneeId: convertAssignee || null,
      });
      if (ticketId) {
        // user stays on inquiry or can click jump button
      }
    } finally {
      setConverting(false);
    }
  }

  async function handleSubmitNew(e: React.FormEvent) {
    e.preventDefault();
    if (!newSubject.trim() || !newMessage.trim()) return;
    setSubmittingNew(true);
    try {
      await onCreateInquiry({
        senderName: newSender.trim() || 'Employee Requester',
        senderEmail: newEmail.trim() || 'requester@company.internal',
        department: newDept.trim() || 'Operations',
        channel: newChannel,
        subject: newSubject.trim(),
        message: newMessage.trim(),
      });
      setNewSender('');
      setNewEmail('');
      setNewSubject('');
      setNewMessage('');
      setShowNewForm(false);
    } finally {
      setSubmittingNew(false);
    }
  }

  const counts = useMemo(() => {
    return {
      all: inquiries.length,
      new: inquiries.filter((i) => i.triageState === 'new').length,
      replied: inquiries.filter((i) => i.triageState === 'replied').length,
      converted: inquiries.filter((i) => i.triageState === 'converted').length,
      archived: inquiries.filter((i) => i.triageState === 'archived').length,
    };
  }, [inquiries]);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Intake Triage · Email, Slack &amp; Web</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">User Inquiries</h1>
          <p className="text-sm text-slate-600 mt-1">
            Answer incoming employee questions directly or promote complex issues into tracked tickets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNewForm((prev) => !prev)}
          className="ops-btn-primary self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Log User Inquiry
        </button>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleSubmitNew}
          className="surface-elevated rounded-xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#0B1120]">Submit Internal User Inquiry</h2>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="text-xs text-slate-500 hover:text-[#0B1120] cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              value={newSender}
              onChange={(e) => setNewSender(e.target.value)}
              placeholder="Sender Name"
              className="px-3 py-2 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 transition-colors"
            />
            <input
              type="email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="sender@company.internal"
              className="px-3 py-2 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 transition-colors"
            />
            <input
              type="text"
              value={newDept}
              onChange={(e) => setNewDept(e.target.value)}
              placeholder="Department"
              className="px-3 py-2 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 transition-colors"
            />
            <select
              value={newChannel}
              onChange={(e) =>
                setNewChannel(e.target.value as 'Web Portal' | 'Slack Bridge' | 'Email Intake')
              }
              className="px-2.5 py-2 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 transition-colors"
            >
              <option value="Web Portal">Web Portal</option>
              <option value="Slack Bridge">Slack Bridge</option>
              <option value="Email Intake">Email Intake</option>
            </select>
          </div>
          <input
            type="text"
            value={newSubject}
            onChange={(e) => setNewSubject(e.target.value)}
            placeholder="Inquiry subject..."
            required
            className="w-full px-3 py-2 text-sm bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 transition-colors"
          />
          <textarea
            rows={2}
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            placeholder="User question or request details..."
            required
            className="w-full px-3 py-2 text-sm bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 transition-colors"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submittingNew}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer"
            >
              {submittingNew ? 'Submitting...' : 'Add to Inbox'}
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="surface-elevated rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="ops-segmented overflow-x-auto">
          {(
            [
              {key: 'all', label: `All (${counts.all})`},
              {key: 'new', label: `New (${counts.new})`},
              {key: 'replied', label: `Replied (${counts.replied})`},
              {key: 'converted', label: `Converted (${counts.converted})`},
              {key: 'archived', label: `Archived (${counts.archived})`},
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key)}
              className={`ops-segmented-btn ${
                filter === tab.key ? 'ops-segmented-btn-active' : ''
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative md:w-64">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search inquiries..."
            className="ops-input ps-8 py-1.5 text-xs"
          />
        </div>
      </div>

      {/* Master-Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 surface-elevated rounded-xl divide-y divide-slate-100 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No inquiries match the current filter.
            </div>
          ) : (
            filtered.map((item) => {
              const isSelected = selected?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-4 transition-colors cursor-pointer block ${
                    isSelected ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span className="font-mono font-medium text-[#0B1120] tabular-nums">
                      {item.id} · {item.channel}
                    </span>
                    <span
                      className={`font-medium capitalize ${
                        item.triageState === 'new'
                          ? 'text-blue-700'
                          : item.triageState === 'converted'
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {item.triageState}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#0B1120] mt-1 line-clamp-1">
                    {item.subject}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 truncate">
                    {item.senderName} · {item.department} · {formatRelativeTime(item.receivedAt)}
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7 surface-elevated rounded-xl overflow-hidden">
          {!selected ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Select an inquiry from the inbox to respond or convert it into a support ticket.
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              <div className="p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-mono font-medium text-slate-700">
                    {selected.id} · {selected.channel} · {formatRelativeTime(selected.receivedAt)}
                  </span>
                  {selected.triageState !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => onUpdateInquiryState(selected.id, 'archived')}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Archive
                    </button>
                  )}
                </div>
                <h2 className="font-display text-base font-bold text-[#0B1120] mt-1.5">{selected.subject}</h2>
                <div className="text-xs text-slate-600 mt-1">
                  From <span className="font-medium text-[#0B1120]">{selected.senderName}</span> (
                  {selected.senderEmail}) · {selected.department}
                </div>
                <div className="mt-4 p-4 rounded-lg bg-slate-50/80 border border-slate-200/80 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {selected.message}
                </div>

                {selected.quickReply && (
                  <div className="mt-4 p-4 rounded-lg bg-emerald-50/60 border border-emerald-200/90">
                    <div className="flex items-center justify-between text-xs text-emerald-800 font-medium mb-1">
                      <span className="inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Direct Reply Sent by {selected.repliedBy}
                      </span>
                      {selected.repliedAt && (
                        <span className="font-mono tabular-nums">
                          {formatRelativeTime(selected.repliedAt)}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-slate-700 leading-relaxed">{selected.quickReply}</p>
                  </div>
                )}

                {selected.linkedTicketId && (
                  <div className="mt-4 p-4 rounded-lg bg-blue-50/60 border border-blue-200 flex items-center justify-between gap-3">
                    <div className="text-xs text-slate-700">
                      Promoted to tracked support ticket{' '}
                      <span className="font-mono font-semibold text-[#0B1120]">
                        {selected.linkedTicketId}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenTicket(selected.linkedTicketId!)}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      Open {selected.linkedTicketId}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Direct Reply Action */}
              <form onSubmit={handleQuickReply} className="p-5 space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#0B1120]">
                  <Mail className="w-3.5 h-3.5 text-slate-500" />
                  Send Direct Answer
                </div>
                <textarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder={`Reply directly to ${selected.senderName} without opening a formal ticket...`}
                  className="w-full px-3 py-2 text-sm bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700 focus:ring-2 focus:ring-blue-700/15 transition-colors"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0B1120] rounded-md hover:bg-slate-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {sendingReply ? 'Sending...' : 'Send Direct Reply'}
                  </button>
                </div>
              </form>

              {/* Convert to Support Ticket Action */}
              {!selected.linkedTicketId && (
                <div className="p-5 bg-slate-50/80 space-y-3">
                  <div className="text-xs font-semibold text-[#0B1120]">
                    Escalate or Convert to Tracked Support Ticket
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Ticket Type
                      </label>
                      <select
                        value={convertKind}
                        onChange={(e) => setConvertKind(e.target.value as TicketKind)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300/90 rounded-md text-[#0B1120] focus:outline-none focus:border-blue-700"
                      >
                        <option value="request">Service Request</option>
                        <option value="incident">Incident</option>
                        <option value="problem">Problem</option>
                        <option value="change">Change</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Priority
                      </label>
                      <select
                        value={convertPriority}
                        onChange={(e) => setConvertPriority(e.target.value as TicketPriority)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300/90 rounded-md text-[#0B1120] focus:outline-none focus:border-blue-700"
                      >
                        <option value="critical">Critical</option>
                        <option value="high">High</option>
                        <option value="medium">Medium</option>
                        <option value="low">Low</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Assign Specialist
                      </label>
                      <select
                        value={convertAssignee}
                        onChange={(e) => setConvertAssignee(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-300/90 rounded-md text-[#0B1120] focus:outline-none focus:border-blue-700"
                      >
                        <option value="">Unassigned</option>
                        {agents.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={converting}
                      onClick={handleConvert}
                      className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {converting ? 'Converting...' : 'Convert to Ticket'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
