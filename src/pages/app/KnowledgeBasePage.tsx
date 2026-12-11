import {Archive, BookOpen, CheckCircle2, Clock, Plus, Search, ThumbsUp} from 'lucide-react';
import {useMemo, useState} from 'react';
import {formatRelativeTime} from '../../lib/opslyFormat';
import type {Agent, KnowledgeArticle, KnowledgeArticleStatus} from '../../types/opsly';

export interface KnowledgeBasePageProps {
  articles: KnowledgeArticle[];
  activeAgent: Agent;
  canApprove?: boolean;
  onCreateArticle: (payload: {
    title: string;
    category: string;
    summary: string;
    content: string;
    tags?: string[];
    expiresAt?: string;
    status?: KnowledgeArticleStatus;
  }) => Promise<void>;
  onUpdateArticle?: (id: string, patch: Partial<KnowledgeArticle>) => Promise<void>;
  onMarkHelpful: (id: string) => Promise<void>;
}

export function KnowledgeBasePage({
  articles,
  canApprove = false,
  onCreateArticle,
  onUpdateArticle,
  onMarkHelpful,
}: KnowledgeBasePageProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState<'all' | KnowledgeArticleStatus>('all');
  const [selectedId, setSelectedId] = useState<string | null>(articles[0]?.id ?? null);
  const [showNew, setShowNew] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Identity & Access');
  const [tagsText, setTagsText] = useState('');
  const [summary, setSummary] = useState('');
  const [content, setContent] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [status, setStatus] = useState<KnowledgeArticleStatus>(
    canApprove ? 'approved' : 'pending_approval',
  );
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editExpiresAt, setEditExpiresAt] = useState('');

  const categories = useMemo(() => {
    const unique = Array.from(new Set(articles.map((a) => a.category)));
    return ['All', ...unique];
  }, [articles]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return articles.filter((a) => {
      const artStatus = a.status || 'approved';
      if (categoryFilter !== 'All' && a.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && artStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        a.id.toLowerCase().includes(q) ||
        a.title.toLowerCase().includes(q) ||
        a.summary.toLowerCase().includes(q) ||
        a.content.toLowerCase().includes(q) ||
        (a.tags || []).some((tg) => tg.toLowerCase().includes(q))
      );
    });
  }, [articles, categoryFilter, statusFilter, search]);

  const selected = useMemo(
    () => articles.find((a) => a.id === selectedId) || filtered[0] || null,
    [articles, selectedId, filtered],
  );

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setSaving(true);
    try {
      const tags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      await onCreateArticle({
        title: title.trim(),
        category: category.trim() || 'General',
        summary: summary.trim(),
        content: content.trim(),
        tags: tags.length > 0 ? tags : undefined,
        expiresAt: expiresAt || undefined,
        status,
      });
      setTitle('');
      setSummary('');
      setContent('');
      setTagsText('');
      setExpiresAt('');
      setShowNew(false);
    } finally {
      setSaving(false);
    }
  }

  function startEditing(art: KnowledgeArticle) {
    setEditTitle(art.title);
    setEditSummary(art.summary);
    setEditContent(art.content);
    setEditExpiresAt(art.expiresAt || '');
    setEditing(true);
  }

  async function saveEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!selected || !onUpdateArticle) return;
    setSaving(true);
    try {
      await onUpdateArticle(selected.id, {
        title: editTitle.trim(),
        summary: editSummary.trim(),
        content: editContent.trim(),
        expiresAt: editExpiresAt || undefined,
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  function isExpiringSoon(dateStr?: string): 'expired' | 'soon' | null {
    if (!dateStr) return null;
    const ms = new Date(dateStr).getTime() - Date.now();
    if (Number.isNaN(ms)) return null;
    if (ms < 0) return 'expired';
    if (ms < 14 * 86400000) return 'soon';
    return null;
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Approved Runbooks · Gemini AI Index</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            Knowledge Management
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Approved troubleshooting runbooks with version control, review approvals, expiration dates, and Gemini AI RAG grounding.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowNew((prev) => !prev)}
          className="ops-btn-primary self-start sm:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          New Runbook
        </button>
      </div>

      {showNew && (
        <form onSubmit={handleCreate} className="surface-elevated rounded-xl p-5 space-y-3 bg-white">
          <div className="font-display text-sm font-bold text-[#0B1120]">Create Knowledge Article</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Article title..."
              required
              className="sm:col-span-2 px-3 py-2 text-sm bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700"
            />
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
              className="px-3 py-2 text-sm bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="Tags (comma-separated, e.g. vpn, mfa)"
              className="px-3 py-2 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700"
            />
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-500 whitespace-nowrap">Expires:</label>
              <input
                type="date"
                value={expiresAt}
                onChange={(e) => setExpiresAt(e.target.value)}
                className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120]"
              />
            </div>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as KnowledgeArticleStatus)}
              className="px-2.5 py-1.5 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120]"
            >
              <option value="draft">Save as Draft</option>
              <option value="pending_approval">Submit for Approval</option>
              {canApprove && <option value="approved">Publish Approved (AI RAG Active)</option>}
            </select>
          </div>
          <input
            type="text"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            placeholder="One-line summary for search & ticket macro preview..."
            className="w-full px-3 py-2 text-sm bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700"
          />
          <textarea
            rows={4}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Step-by-step troubleshooting instructions..."
            required
            className="w-full px-3 py-2 text-sm bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] focus:bg-white focus:outline-none focus:border-blue-700"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Article'}
            </button>
          </div>
        </form>
      )}

      <div className="surface-elevated rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 bg-white">
        <div className="ops-segmented overflow-x-auto">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`ops-segmented-btn ${
                categoryFilter === cat ? 'ops-segmented-btn-active' : ''
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | KnowledgeArticleStatus)}
            aria-label="Filter by article status"
            className="ops-select w-auto py-1.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="approved">Approved (AI Active)</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="draft">Draft</option>
            <option value="expired">Expired</option>
            <option value="archived">Archived</option>
          </select>

          <div className="relative md:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search runbooks, tags..."
              className="ops-input ps-8 py-1.5 text-xs"
            />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 surface-elevated rounded-xl divide-y divide-slate-100 overflow-hidden bg-white">
          {filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No knowledge articles match your current filter.
            </div>
          ) : (
            filtered.map((art) => {
              const artStatus = art.status || 'approved';
              const expState = isExpiringSoon(art.expiresAt);
              return (
                <button
                  key={art.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(art.id);
                    setEditing(false);
                  }}
                  className={`w-full text-start p-4 transition-colors cursor-pointer block ${
                    selected?.id === art.id ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-mono text-slate-500">
                    <span>
                      {art.id} · v{art.version || 1} · {art.category}
                    </span>
                    <span
                      className={`font-semibold capitalize ${
                        artStatus === 'approved'
                          ? 'text-emerald-700'
                          : artStatus === 'pending_approval'
                            ? 'text-amber-700'
                            : artStatus === 'expired'
                              ? 'text-red-700'
                              : 'text-slate-500'
                      }`}
                    >
                      {artStatus.replace('_', ' ')}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-[#0B1120] mt-1">{art.title}</div>
                  <div className="text-xs text-slate-500 mt-1 line-clamp-2">{art.summary}</div>
                  {expState && (
                    <div
                      className={`mt-1.5 text-[11px] font-medium ${
                        expState === 'expired' ? 'text-red-700' : 'text-amber-700'
                      }`}
                    >
                      {expState === 'expired'
                        ? `Expired on ${art.expiresAt}`
                        : `Review due soon (${art.expiresAt})`}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div className="lg:col-span-7 surface-elevated rounded-xl p-6 bg-white">
          {!selected ? (
            <div className="text-sm text-slate-500 text-center py-8">
              Select a knowledge base article to read its procedure.
            </div>
          ) : editing ? (
            <form onSubmit={saveEdit} className="space-y-3">
              <div className="font-display text-sm font-bold text-[#0B1120]">
                Edit {selected.id} (creates v{(selected.version || 1) + 1})
              </div>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <input
                type="text"
                value={editSummary}
                onChange={(e) => setEditSummary(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md"
              />
              <textarea
                rows={6}
                value={editContent}
                onChange={(e) => setEditContent(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
              />
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-slate-500">Expiration:</span>
                  <input
                    type="date"
                    value={editExpiresAt}
                    onChange={(e) => setEditExpiresAt(e.target.value)}
                    className="px-2 py-1 border border-slate-300 rounded-md"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="px-3 py-1.5 text-xs text-slate-700 border border-slate-300 rounded-md cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Revision'}
                  </button>
                </div>
              </div>
            </form>
          ) : (
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
                <span className="font-mono font-medium text-[#0B1120]">
                  {selected.id} · v{selected.version || 1} · {selected.category} ·{' '}
                  <span className="uppercase">
                    {(selected.status || 'approved').replace('_', ' ')}
                  </span>
                </span>
                <span className="font-mono tabular-nums">
                  Updated {formatRelativeTime(selected.updatedAt)}
                </span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#0B1120] mt-2">
                {selected.title}
              </h2>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1">
                <span>Maintained by {selected.authorName}</span>
                {selected.approvedBy && <span>Approved by {selected.approvedBy}</span>}
                {selected.expiresAt && (
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Clock className="w-3 h-3" />
                    Expires {selected.expiresAt}
                  </span>
                )}
              </div>

              {selected.tags && selected.tags.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-3 text-xs font-mono text-blue-700">
                  {selected.tags.map((tag) => (
                    <span key={tag}>#{tag}</span>
                  ))}
                </div>
              )}

              <div className="mt-4 pt-4 border-t border-slate-100 text-sm text-slate-700 leading-relaxed whitespace-pre-line font-sans">
                {selected.content}
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                  <BookOpen className="w-3.5 h-3.5" />
                  {(selected.status || 'approved') === 'approved'
                    ? 'Active in AI Support Assistant & ticket macros'
                    : 'Not indexed by AI Support Assistant until approved'}
                </span>

                <div className="flex flex-wrap items-center gap-2">
                  {onUpdateArticle && (
                    <button
                      type="button"
                      onClick={() => startEditing(selected)}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300/90 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      Edit Revision
                    </button>
                  )}
                  {canApprove && onUpdateArticle && (selected.status || 'approved') !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => onUpdateArticle(selected.id, {status: 'approved'})}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve Article
                    </button>
                  )}
                  {canApprove && onUpdateArticle && selected.status !== 'archived' && (
                    <button
                      type="button"
                      onClick={() => onUpdateArticle(selected.id, {status: 'archived'})}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300/90 rounded-md hover:bg-slate-50 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Archive className="w-3.5 h-3.5" />
                      Archive
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onMarkHelpful(selected.id)}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300/90 rounded-md hover:bg-slate-50 shadow-xs inline-flex items-center gap-1.5 tabular-nums cursor-pointer"
                  >
                    <ThumbsUp className="w-3.5 h-3.5" />
                    Helpful ({selected.helpfulCount})
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
