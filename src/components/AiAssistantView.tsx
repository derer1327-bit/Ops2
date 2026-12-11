import {
  AlertTriangle,
  BookOpen,
  Bot,
  CheckCircle2,
  Loader2,
  Send,
  ShieldCheck,
  ThumbsDown,
  ThumbsUp,
  UserCheck,
} from 'lucide-react';
import {useState} from 'react';
import {useI18n} from '../i18n/I18nContext';
import {formatRelativeTime} from '../lib/opslyFormat';
import type {
  Agent,
  AiActivityLog,
  AiChatMessageRecord,
  Ticket,
  TicketImpact,
  TicketPriority,
  TicketUrgency,
} from '../types/opsly';

interface AiAssistantViewProps {
  activeAgent: Agent;
  aiLogs: AiActivityLog[];
  isStaffViewer: boolean;
  onApiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  onTicketCreated: (ticket: Ticket) => void;
  onOpenTicket: (ticketId: string) => void;
}

const STARTER_PROMPTS = [
  'My laptop cannot connect to corporate Wi-Fi after password rotation.',
  'Check the current status of my open tickets.',
  'My VPN drops every 10 minutes on macOS.',
];

export function AiAssistantView({
  activeAgent,
  aiLogs,
  isStaffViewer,
  onApiFetch,
  onTicketCreated,
  onOpenTicket,
}: AiAssistantViewProps) {
  const {t, lang} = useI18n();
  const [messages, setMessages] = useState<AiChatMessageRecord[]>([
    {
      id: 'ai-welcome',
      role: 'assistant',
      timestamp: new Date().toISOString(),
      text:
        lang === 'ar'
          ? `مرحباً ${activeAgent.name}! أنا مساعد الدعم التقني الذكي. اسألني عن أي مشكلة تقنية وسأبحث في قاعدة المعرفة المعتمدة فقط، أو سأساعدك في فتح تذكرة بعد تأكيدك.`
          : `Hello ${activeAgent.name}. I am IT Support Assistant, grounded strictly in your organization's approved knowledge base and your authorized tickets. Describe an issue or ask for a ticket status update.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [pendingProposal, setPendingProposal] = useState<{
    messageId: string;
    title: string;
    category: string;
    priority: TicketPriority;
    impact: TicketImpact;
    urgency: TicketUrgency;
    summary: string;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  async function sendMessage(textOverride?: string) {
    const query = (textOverride ?? input).trim();
    if (!query || sending) return;
    setError('');
    if (!textOverride) setInput('');

    const userMsg: AiChatMessageRecord = {
      id: `usr-${Date.now()}`,
      role: 'user',
      text: query,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setSending(true);

    try {
      const res = await onApiFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({
          message: query,
          history: nextHistory.slice(-8).map((m) => ({role: m.role, text: m.text})),
        }),
      });
      const data = (await res.json()) as {
        reply: string;
        citedArticles?: Array<{id: string; title: string; category: string}>;
        suggestedAction?: AiChatMessageRecord['suggestedAction'];
      };

      const aiId = `ai-${Date.now()}`;
      const aiMsg: AiChatMessageRecord = {
        id: aiId,
        role: 'assistant',
        text: data.reply,
        timestamp: new Date().toISOString(),
        citedArticles: data.citedArticles || [],
        suggestedAction: data.suggestedAction,
      };
      setMessages((prev) => [...prev, aiMsg]);

      if (data.suggestedAction?.type === 'create_incident') {
        setPendingProposal({
          messageId: aiId,
          title: data.suggestedAction.title || query.slice(0, 80),
          category: data.suggestedAction.category || 'General Support',
          priority: data.suggestedAction.priority || 'medium',
          impact: data.suggestedAction.impact || 'user',
          urgency: data.suggestedAction.urgency || 'medium',
          summary: data.suggestedAction.summary || query,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach IT Support Assistant.');
    } finally {
      setSending(false);
    }
  }

  async function handleConfirmCreateTicket() {
    if (!pendingProposal || confirmBusy) return;
    setConfirmBusy(true);
    try {
      const conversationSummary = messages
        .slice(-6)
        .map((m) => `${m.role === 'user' ? activeAgent.name : 'IT Support Assistant'}: ${m.text}`)
        .join('\n');

      const res = await onApiFetch('/api/ai/confirm-ticket', {
        method: 'POST',
        body: JSON.stringify({
          confirmed: true,
          subject: pendingProposal.title,
          category: pendingProposal.category,
          impact: pendingProposal.impact,
          urgency: pendingProposal.urgency,
          conversationSummary: `${pendingProposal.summary}\n\n--- AI Triage Summary ---\n${conversationSummary}`,
        }),
      });
      const created = (await res.json()) as Ticket;
      setPendingProposal(null);
      setMessages((prev) => [
        ...prev,
        {
          id: `sys-${Date.now()}`,
          role: 'system',
          text: `Confirmed & created ${created.ticketNumber || created.id} (${created.priority.toUpperCase()}) with full AI troubleshooting summary passed to ${created.team}.`,
          timestamp: new Date().toISOString(),
        },
      ]);
      onTicketCreated(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create incident.');
    } finally {
      setConfirmBusy(false);
    }
  }

  async function handleEscalateHuman() {
    const conversationSummary = messages
      .slice(-6)
      .map((m) => `${m.role}: ${m.text}`)
      .join('\n');
    try {
      const res = await onApiFetch('/api/ai/escalate', {
        method: 'POST',
        body: JSON.stringify({
          topic: messages.find((m) => m.role === 'user')?.text.slice(0, 60) || 'AI Escalation',
          conversationSummary,
        }),
      });
      const data = (await res.json()) as {thread: {id: string}};
      setMessages((prev) => [
        ...prev,
        {
          id: `esc-${Date.now()}`,
          role: 'system',
          text: `Escalated conversation (${data.thread.id}) to a live Service Desk Agent queue with full AI summary.`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Escalation failed.');
    }
  }

  async function handleFeedback(msgId: string, helpful: boolean) {
    setMessages((prev) =>
      prev.map((m) =>
        m.id === msgId ? {...m, helpfulFeedback: helpful ? 'helpful' : 'not_helpful'} : m,
      ),
    );
    await onApiFetch('/api/ai/feedback', {
      method: 'POST',
      body: JSON.stringify({messageId: msgId, helpful}),
    }).catch(() => {});
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Gemini RAG · Grounded Support</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            {t('page_ai_assistant')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Gemini-powered RAG assistant grounded exclusively in approved internal knowledge articles and scoped user records.
          </p>
        </div>

        <button
          type="button"
          onClick={handleEscalateHuman}
          className="ops-btn-secondary self-start sm:self-auto"
        >
          <UserCheck className="w-3.5 h-3.5 text-blue-700" />
          <span>Escalate to Human Agent</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Main Chat Surface */}
        <div className="lg:col-span-8 surface-elevated rounded-xl overflow-hidden flex flex-col bg-white min-h-[540px] max-h-[75vh]">
          <div className="ops-panel-header">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#0B1120]">
              <Bot className="w-4 h-4 text-blue-700" />
              <span>IT Support Assistant (RAG Verified)</span>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-emerald-800">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Approved KB Only · Confirmation Required</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.role === 'user'
                    ? 'items-end'
                    : msg.role === 'system'
                      ? 'items-center'
                      : 'items-start'
                }`}
              >
                {msg.role === 'system' ? (
                  <div className="px-4 py-2 text-xs text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-lg max-w-xl text-center">
                    {msg.text}
                  </div>
                ) : (
                  <div
                    className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed space-y-2.5 ${
                      msg.role === 'user'
                        ? 'bg-[#0B1120] text-white'
                        : 'bg-slate-50 border border-slate-200/90 text-[#0B1120]'
                    }`}
                  >
                    <div className="whitespace-pre-line">{msg.text}</div>

                    {msg.citedArticles && msg.citedArticles.length > 0 && (
                      <div className="pt-2 border-t border-slate-200/80 space-y-1">
                        <div className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                          <BookOpen className="w-3 h-3 text-blue-700" />
                          <span>Cited Approved Runbooks</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.citedArticles.map((art) => (
                            <span
                              key={art.id}
                              className="px-2 py-0.5 text-[11px] font-mono bg-white border border-slate-200 rounded text-blue-700"
                            >
                              {art.id} · {art.title}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {msg.role === 'assistant' && msg.id !== 'ai-welcome' && (
                      <div className="pt-1 flex items-center gap-2 text-[11px] text-slate-400">
                        <span>Was this helpful?</span>
                        <button
                          type="button"
                          onClick={() => handleFeedback(msg.id, true)}
                          className={`p-1 rounded hover:bg-slate-200/60 cursor-pointer ${
                            msg.helpfulFeedback === 'helpful' ? 'text-emerald-700' : ''
                          }`}
                          aria-label="Helpful"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFeedback(msg.id, false)}
                          className={`p-1 rounded hover:bg-slate-200/60 cursor-pointer ${
                            msg.helpfulFeedback === 'not_helpful' ? 'text-red-700' : ''
                          }`}
                          aria-label="Not helpful"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin text-blue-700" />
                <span>Searching approved knowledge base &amp; formulating troubleshooting steps...</span>
              </div>
            )}

            {/* Explicit Confirmation Card before Consequential Ticket Creation */}
            {pendingProposal && (
              <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-xl space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-blue-900">
                      Confirm Incident Creation
                    </div>
                    <div className="text-sm font-bold text-[#0B1120] mt-0.5">
                      {pendingProposal.title}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5 font-mono">
                      Category: {pendingProposal.category} · Impact: {pendingProposal.impact} · Urgency:{' '}
                      {pendingProposal.urgency} ({pendingProposal.priority.toUpperCase()})
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={confirmBusy}
                    onClick={handleConfirmCreateTicket}
                    className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{confirmBusy ? 'Creating Incident...' : 'Confirm & Create Incident'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPendingProposal(null)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    Resolved — No Ticket Needed
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg flex items-center gap-2"
              >
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}
          </div>

          <div className="p-3.5 border-t border-slate-200 bg-slate-50/60 space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {STARTER_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  onClick={() => sendMessage(prompt)}
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:border-blue-400 cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Describe your IT issue or ask about an existing ticket..."
                className="ops-input flex-1 bg-white"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="ops-btn-primary px-4 py-2.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send</span>
              </button>
            </form>
          </div>
        </div>

        {/* Right Guardrails & AI Audit Log */}
        <div className="lg:col-span-4 space-y-4">
          <div className="surface-elevated rounded-xl overflow-hidden bg-white">
            <div className="ops-panel-header">
              <h2 className="font-display text-xs font-bold text-[#0B1120] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
                <span>Security &amp; RAG Guardrails</span>
              </h2>
            </div>
            <ul className="p-5 text-xs text-slate-600 space-y-2.5 leading-relaxed">
              <li>• Grounded strictly in approved, non-expired internal Knowledge Base articles.</li>
              <li>• Ticket status lookup restricted to records authorized for {activeAgent.email}.</li>
              <li>• Never leaks credentials or approves privileged access independently.</li>
              <li>• Explicit user confirmation required before creating incidents.</li>
            </ul>
          </div>

          {isStaffViewer && (
            <div className="surface-elevated rounded-xl overflow-hidden bg-white">
              <div className="ops-panel-header">
                <h2 className="font-display text-xs font-bold text-[#0B1120]">
                  AI Activity Log ({aiLogs.length})
                </h2>
              </div>
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {aiLogs.length === 0 ? (
                  <div className="p-4 text-xs text-slate-400 text-center">
                    No AI interactions logged yet.
                  </div>
                ) : (
                  aiLogs.slice(0, 20).map((log) => (
                    <div key={log.id} className="px-4 py-2.5 text-xs">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-[#0B1120]">{log.userName}</span>
                        <span className="font-mono text-slate-400">
                          {formatRelativeTime(log.timestamp)}
                        </span>
                      </div>
                      <div className="text-slate-600 mt-0.5 line-clamp-2">{log.summary}</div>
                      {log.action === 'incident_confirmed_create' && (
                        <button
                          type="button"
                          onClick={() => {
                            const match = log.summary.match(/OPS-\d+/);
                            if (match) onOpenTicket(match[0]);
                          }}
                          className="text-[11px] font-mono text-blue-700 hover:underline mt-0.5 cursor-pointer"
                        >
                          Inspect ticket
                        </button>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
