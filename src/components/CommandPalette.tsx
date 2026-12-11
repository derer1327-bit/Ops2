import {
  AlertOctagon,
  BookOpen,
  Database,
  GitPullRequest,
  Inbox,
  MessageCircle,
  Search,
  Ticket as TicketIcon,
  X,
} from 'lucide-react';
import {useEffect, useMemo, useRef, useState} from 'react';
import type {PageKey, WorkspacePayload} from '../types/opsly';

interface CommandPaletteProps {
  open: boolean;
  workspace: WorkspacePayload;
  onClose: () => void;
  onNavigate: (tab: PageKey, ticketId?: string) => void;
}

interface SearchHit {
  id: string;
  title: string;
  subtitle: string;
  tab: PageKey;
  ticketId?: string;
  kindLabel: string;
  icon: typeof TicketIcon;
}

export function CommandPalette({open, workspace, onClose, onNavigate}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits: SearchHit[] = [];

    for (const t of workspace.tickets) {
      hits.push({
        id: t.id,
        title: `${t.id} — ${t.subject}`,
        subtitle: `${t.requesterName} · ${t.team || t.department} · ${t.status.replace('_', ' ')}`,
        tab: 'tickets',
        ticketId: t.id,
        kindLabel: 'Ticket',
        icon: TicketIcon,
      });
    }
    for (const c of workspace.chatThreads) {
      hits.push({
        id: c.id,
        title: `${c.id} — ${c.topic}`,
        subtitle: `${c.participantName} · ${c.department}`,
        tab: 'chat',
        kindLabel: 'Live Chat',
        icon: MessageCircle,
      });
    }
    for (const i of workspace.inquiries) {
      hits.push({
        id: i.id,
        title: `${i.id} — ${i.subject}`,
        subtitle: `${i.senderName} · ${i.channel}`,
        tab: 'inquiries',
        kindLabel: 'Inquiry',
        icon: Inbox,
      });
    }
    for (const p of workspace.problems) {
      hits.push({
        id: p.id,
        title: `${p.id} — ${p.title}`,
        subtitle: `Problem · ${p.status.replace('_', ' ')}`,
        tab: 'problems',
        kindLabel: 'Problem',
        icon: AlertOctagon,
      });
    }
    for (const chg of workspace.changes) {
      hits.push({
        id: chg.id,
        title: `${chg.id} — ${chg.title}`,
        subtitle: `Change · ${chg.scheduledWindow}`,
        tab: 'changes',
        kindLabel: 'Change',
        icon: GitPullRequest,
      });
    }
    for (const ast of workspace.assets) {
      hits.push({
        id: ast.id,
        title: `${ast.id} — ${ast.name}`,
        subtitle: `${ast.type} · ${ast.serialOrTag} · ${ast.status}`,
        tab: 'assets_cmdb',
        kindLabel: 'Asset',
        icon: Database,
      });
    }
    for (const kb of workspace.articles) {
      hits.push({
        id: kb.id,
        title: `${kb.id} — ${kb.title}`,
        subtitle: `${kb.category} · ${kb.authorName}`,
        tab: 'kb',
        kindLabel: 'Runbook',
        icon: BookOpen,
      });
    }

    if (!q) return hits.slice(0, 8);
    return hits
      .filter(
        (h) =>
          h.title.toLowerCase().includes(q) ||
          h.subtitle.toLowerCase().includes(q) ||
          h.kindLabel.toLowerCase().includes(q),
      )
      .slice(0, 10);
  }, [workspace, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/55 backdrop-blur-[2px] pt-20 px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Global workspace search"
    >
      <div
        className="w-full max-w-xl surface-elevated rounded-xl shadow-2xl overflow-hidden page-enter bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 py-3.5 border-b border-slate-200 flex items-center gap-3 bg-white">
          <Search className="w-4 h-4 text-blue-700 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && results[0]) {
                onNavigate(results[0].tab, results[0].ticketId);
                onClose();
              }
            }}
            placeholder="Jump to ticket, change, problem, asset, or knowledge runbook..."
            className="flex-1 text-sm text-[#0B1120] placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-[#0B1120] hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 bg-white">
          {results.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              No records match "{query}".
            </div>
          ) : (
            results.map((hit) => {
              const Icon = hit.icon;
              return (
                <button
                  key={`${hit.kindLabel}-${hit.id}`}
                  type="button"
                  onClick={() => {
                    onNavigate(hit.tab, hit.ticketId);
                    onClose();
                  }}
                  className="group w-full px-4 py-2.5 text-start hover:bg-slate-50/90 flex items-center justify-between gap-3 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-slate-400 group-hover:text-blue-700 transition-colors shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#0B1120] truncate">{hit.title}</div>
                      <div className="text-xs text-slate-500 truncate">{hit.subtitle}</div>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono text-slate-400 group-hover:text-slate-600 shrink-0">
                    {hit.kindLabel}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-[11px] text-slate-500">
          <span>Enter to open top match</span>
          <span className="font-mono">Esc to close</span>
        </div>
      </div>
    </div>
  );
}
