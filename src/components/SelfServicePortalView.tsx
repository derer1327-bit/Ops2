import {
  ArrowUpRight,
  BookOpen,
  Bot,
  CheckCircle2,
  Clock,
  Laptop,
  MessageCircle,
  PackageCheck,
  Plus,
  Search,
  Send,
  Star,
  ThumbsUp,
  Ticket as TicketIcon,
  X,
} from 'lucide-react';
import {useMemo, useState} from 'react';
import {useI18n} from '../i18n/I18nContext';
import {formatRelativeTime, priorityLabel, statusLabel} from '../lib/opslyFormat';
import type {
  Agent,
  AssetItem,
  CatalogItem,
  CatalogRequest,
  KnowledgeArticle,
  PageKey,
  Ticket,
} from '../types/opsly';

interface SelfServicePortalViewProps {
  activeAgent: Agent;
  tickets: Ticket[];
  catalogItems: CatalogItem[];
  catalogRequests: CatalogRequest[];
  articles: KnowledgeArticle[];
  assets: AssetItem[];
  onNavigateTab: (tab: PageKey) => void;
  onSelectTicket: (ticketId: string) => void;
  onOpenNewTicket: () => void;
  onAddComment: (ticketId: string, visibility: 'public' | 'internal', body: string) => Promise<void>;
  onSubmitCsat: (ticketId: string, score: 1 | 2 | 3 | 4 | 5, note: string) => Promise<void>;
  onCreateCatalogRequest: (payload: {
    catalogItemId: string;
    requesterName: string;
    department: string;
    formResponses: Record<string, string>;
    justification: string;
  }) => Promise<void>;
  onMarkHelpful: (articleId: string) => Promise<void>;
}

export function SelfServicePortalView({
  activeAgent,
  tickets,
  catalogItems,
  catalogRequests,
  articles,
  assets,
  onNavigateTab,
  onSelectTicket,
  onOpenNewTicket,
  onAddComment,
  onSubmitCsat,
  onCreateCatalogRequest,
  onMarkHelpful,
}: SelfServicePortalViewProps) {
  const {t, lang} = useI18n();
  const isAr = lang === 'ar';
  const [kbQuery, setKbQuery] = useState('');
  const [portalTab, setPortalTab] = useState<'home' | 'tickets' | 'services' | 'kb' | 'devices'>(
    'home',
  );

  // Inline Ticket Detail / Reply / CSAT drawer
  const [activeTicketId, setActiveTicketId] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyBusy, setReplyBusy] = useState(false);
  const [csatScore, setCsatScore] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [csatNote, setCsatNote] = useState('');
  const [csatBusy, setCsatBusy] = useState(false);

  // Inline Catalog Request modal
  const [requestingItem, setRequestingItem] = useState<CatalogItem | null>(null);
  const [reqDept, setReqDept] = useState(activeAgent.department || 'Operations');
  const [reqResponses, setReqResponses] = useState<Record<string, string>>({});
  const [reqJustification, setReqJustification] = useState('');
  const [reqBusy, setReqBusy] = useState(false);

  // Inline Knowledge Article Reader
  const [readingArticle, setReadingArticle] = useState<KnowledgeArticle | null>(null);

  const myTickets = useMemo(() => {
    const emailLower = activeAgent.email.toLowerCase();
    const matched = tickets.filter(
      (tk) =>
        tk.requesterEmail.toLowerCase() === emailLower ||
        tk.assigneeId === activeAgent.id ||
        tk.watchers.some((w) => w.toLowerCase() === emailLower),
    );
    const q = kbQuery.trim().toLowerCase();
    if (!q) return matched;
    return matched.filter(
      (tk) =>
        tk.subject.toLowerCase().includes(q) ||
        (tk.ticketNumber || tk.id).toLowerCase().includes(q) ||
        tk.category.toLowerCase().includes(q),
    );
  }, [tickets, activeAgent, kbQuery]);

  const myOpenTicketsCount = useMemo(
    () => myTickets.filter((t) => t.status !== 'resolved' && t.status !== 'closed').length,
    [myTickets],
  );

  const myRequests = useMemo(() => {
    const emailLower = activeAgent.email.toLowerCase();
    return catalogRequests.filter((r) => r.requesterEmail.toLowerCase() === emailLower);
  }, [catalogRequests, activeAgent]);

  const myAssets = useMemo(() => {
    const emailLower = activeAgent.email.toLowerCase();
    const nameLower = activeAgent.name.toLowerCase();
    return assets.filter(
      (a) =>
        (a.assignedToEmail && a.assignedToEmail.toLowerCase() === emailLower) ||
        a.ownerName.toLowerCase() === nameLower,
    );
  }, [assets, activeAgent]);

  const filteredServices = useMemo(() => {
    const q = kbQuery.trim().toLowerCase();
    if (!q) return catalogItems;
    return catalogItems.filter(
      (i) =>
        i.name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        i.description.toLowerCase().includes(q),
    );
  }, [catalogItems, kbQuery]);

  const approvedArticles = useMemo(() => {
    const q = kbQuery.trim().toLowerCase();
    return articles
      .filter((a) => !a.status || a.status === 'approved')
      .filter((a) => {
        if (!q) return true;
        return (
          a.title.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q) ||
          a.category.toLowerCase().includes(q)
        );
      });
  }, [articles, kbQuery]);

  const activeTicket = useMemo(
    () => (activeTicketId ? tickets.find((tk) => tk.id === activeTicketId) || null : null),
    [tickets, activeTicketId],
  );

  function openCatalogModal(item: CatalogItem) {
    const initialFields: Record<string, string> = {};
    for (const f of item.formFields || []) {
      initialFields[f.id] = '';
    }
    setReqResponses(initialFields);
    setReqJustification('');
    setRequestingItem(item);
  }

  return (
    <div className="space-y-6">
      {/* Top Welcome & Search Banner */}
      <div className="surface-obsidian bg-arch-grid-dark rounded-xl p-6 sm:p-8 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-[11px] font-mono uppercase tracking-[0.08em] text-blue-300 font-semibold">
              {isAr ? 'بوابة المستخدم النهائي' : 'End User Self-Service Portal'} ·{' '}
              {activeAgent.department || activeAgent.team}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              {isAr
                ? `مرحباً ${activeAgent.name}، كيف يمكننا مساعدتك اليوم؟`
                : `Welcome, ${activeAgent.name}. How can IT support you today?`}
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
              {isAr
                ? 'قدّم بلاغاً، اطلب أجهزة أو صلاحيات، تابع حالة تذاكرك لحظياً، أو استعن بالمساعد الذكي.'
                : 'Report an issue, request hardware or software access, track your live ticket progress, or resolve common issues with approved runbooks.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateTab('ai_assistant')}
              className="px-4 py-2.5 text-xs font-semibold text-[#0B1120] bg-white rounded-lg hover:bg-blue-50 inline-flex items-center gap-2 cursor-pointer shadow-xs transition-colors"
            >
              <Bot className="w-4 h-4 text-blue-700" />
              <span>{t('page_ai_assistant')}</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('chat')}
              className="px-4 py-2.5 text-xs font-semibold text-white bg-white/10 border border-white/20 rounded-lg hover:bg-white/20 inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <MessageCircle className="w-4 h-4 text-blue-300" />
              <span>{isAr ? 'دعم مباشر' : 'Live Support Chat'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenNewTicket}
              className="ops-btn-primary px-4 py-2.5"
            >
              <Plus className="w-4 h-4" />
              <span>{t('btn_new_ticket')}</span>
            </button>
          </div>
        </div>

        <div className="mt-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-2xl">
            <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={kbQuery}
              onChange={(e) => setKbQuery(e.target.value)}
              placeholder={
                isAr
                  ? 'ابحث في التذاكر، كتالوج الخدمات، أو مقالات المعرفة...'
                  : 'Search your tickets, IT service catalog, or knowledge runbooks...'
              }
              className="w-full ps-10 pe-4 py-2.5 text-sm bg-white/10 border border-white/20 rounded-lg text-white placeholder:text-slate-300 focus:bg-white focus:text-[#0B1120] focus:placeholder:text-slate-400 focus:outline-none transition-colors"
            />
          </div>

          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-white/10 border border-white/15 overflow-x-auto">
            {(
              [
                {id: 'home', label: isAr ? 'الرئيسية' : 'Overview'},
                {id: 'tickets', label: `${isAr ? 'تذاكري' : 'My Tickets'} (${myTickets.length})`},
                {id: 'services', label: `${isAr ? 'الخدمات' : 'Services'} (${catalogItems.length})`},
                {id: 'kb', label: `${isAr ? 'المعرفة' : 'Guides'} (${approvedArticles.length})`},
                {id: 'devices', label: `${isAr ? 'أجهزتي' : 'My Devices'} (${myAssets.length})`},
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPortalTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer transition-colors ${
                  portalTab === item.id
                    ? 'bg-white text-[#0B1120] font-semibold'
                    : 'text-slate-200 hover:text-white hover:bg-white/10'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Personal Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setPortalTab('tickets')}
          className="surface-elevated card-interactive rounded-xl p-4.5 text-start cursor-pointer"
        >
          <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-slate-500">
            {isAr ? 'تذاكري المفتوحة' : 'Open Tickets'}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#0B1120] tabular-nums">
            {myOpenTicketsCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {myTickets.length} {isAr ? 'إجمالي التذاكر' : 'total submitted'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setPortalTab('services')}
          className="surface-elevated card-interactive rounded-xl p-4.5 text-start cursor-pointer"
        >
          <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-slate-500">
            {isAr ? 'طلبات الخدمة' : 'Service Requests'}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#0B1120] tabular-nums">
            {myRequests.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {catalogItems.length} {isAr ? 'خدمة متاحة' : 'services available'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setPortalTab('devices')}
          className="surface-elevated card-interactive rounded-xl p-4.5 text-start cursor-pointer"
        >
          <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-slate-500">
            {isAr ? 'أجهزتي المسلمة' : 'Assigned Assets'}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#0B1120] tabular-nums">
            {myAssets.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {isAr ? 'أجهزة وتراخيص باسمك' : 'Hardware & licenses'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setPortalTab('kb')}
          className="surface-elevated card-interactive rounded-xl p-4.5 text-start cursor-pointer"
        >
          <div className="text-[11px] font-mono uppercase tracking-[0.06em] text-slate-500">
            {isAr ? 'الأدلة المعتمدة' : 'Approved Runbooks'}
          </div>
          <div className="mt-1.5 font-display text-2xl font-bold text-[#0B1120] tabular-nums">
            {approvedArticles.length}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {isAr ? 'حلول فورية ذاتية' : 'Instant self-help guides'}
          </div>
        </button>
      </div>

      {/* PORTAL HOME TAB */}
      {portalTab === 'home' && (
        <>
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#0B1120]">
                {isAr ? 'اطلب خدمة سريعة' : 'Request an IT Service'}
              </h2>
              <button
                type="button"
                onClick={() => setPortalTab('services')}
                className="text-xs font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <span>{isAr ? 'عرض جميع الخدمات' : 'View all services'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredServices.slice(0, 8).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openCatalogModal(item)}
                  className="surface-elevated card-interactive rounded-xl p-4.5 text-start cursor-pointer flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                      <span>{item.category}</span>
                      <span>{item.deliverySlaHours}h SLA</span>
                    </div>
                    <div className="text-sm font-bold text-[#0B1120] mt-1.5">{item.name}</div>
                    <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                  <div className="text-xs font-semibold text-blue-700 inline-flex items-center gap-1 pt-1">
                    <PackageCheck className="w-3.5 h-3.5" />
                    <span>{isAr ? 'اطلب الآن' : 'Request Now'}</span>
                  </div>
                </button>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
            {/* My Tickets & Requests */}
            <section className="surface-elevated rounded-xl overflow-hidden bg-white">
              <div className="ops-panel-header">
                <h2 className="font-display text-sm font-bold text-[#0B1120] flex items-center gap-2">
                  <TicketIcon className="w-4 h-4 text-blue-700" />
                  <span>{isAr ? 'تذاكري وطلباتي' : 'My Tickets & Requests'}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setPortalTab('tickets')}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  {isAr ? 'الكل' : 'Manage'}
                </button>
              </div>
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {myTickets.length === 0 && myRequests.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500 space-y-2">
                    <p>
                      {isAr
                        ? 'لا توجد تذاكر مسجلة باسمك حالياً.'
                        : 'No active tickets or requests submitted yet.'}
                    </p>
                    <button
                      type="button"
                      onClick={onOpenNewTicket}
                      className="ops-btn-primary"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t('btn_new_ticket')}</span>
                    </button>
                  </div>
                ) : (
                  <>
                    {myTickets.slice(0, 6).map((tk) => (
                      <button
                        key={tk.id}
                        type="button"
                        onClick={() => setActiveTicketId(tk.id)}
                        className="w-full text-start px-5 py-3 hover:bg-slate-50 transition-colors cursor-pointer block"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-blue-700">
                            {tk.ticketNumber || tk.id}
                          </span>
                          <span className="text-slate-600 font-medium text-[11px]">
                            {statusLabel(tk.status)}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-[#0B1120] mt-1 truncate">
                          {tk.subject}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {priorityLabel(tk.priority)} · {formatRelativeTime(tk.updatedAt)}
                        </div>
                      </button>
                    ))}
                    {myRequests.slice(0, 4).map((req) => (
                      <div key={req.id} className="px-5 py-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono font-semibold text-emerald-700">
                            {req.id}
                          </span>
                          <span className="text-slate-500 capitalize text-[11px]">
                            {req.status}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-[#0B1120] mt-1 truncate">
                          {req.catalogItemName}
                        </div>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </section>

            {/* My Assigned Devices */}
            <section className="surface-elevated rounded-xl overflow-hidden bg-white">
              <div className="ops-panel-header">
                <h2 className="font-display text-sm font-bold text-[#0B1120] flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-blue-700" />
                  <span>{isAr ? 'أجهزتي المسلمة' : 'My Assigned Hardware'}</span>
                </h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {myAssets.length}
                </span>
              </div>
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {myAssets.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    {isAr
                      ? 'لا توجد أجهزة مسجلة باسمك حالياً.'
                      : 'No IT hardware or software licenses assigned.'}
                  </div>
                ) : (
                  myAssets.map((asset) => (
                    <button
                      key={asset.id}
                      type="button"
                      onClick={() => setPortalTab('devices')}
                      className="w-full text-start px-5 py-3 hover:bg-slate-50 transition-colors cursor-pointer block"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-[#0B1120]">
                          {asset.assetCode || asset.id}
                        </span>
                        <span className="text-emerald-700 text-[11px] font-medium">
                          {asset.status}
                        </span>
                      </div>
                      <div className="text-xs font-semibold text-[#0B1120] mt-1">{asset.name}</div>
                      <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                        {asset.serialOrTag} · {asset.location}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </section>

            {/* Approved Runbooks */}
            <section className="surface-elevated rounded-xl overflow-hidden bg-white">
              <div className="ops-panel-header">
                <h2 className="font-display text-sm font-bold text-[#0B1120] flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-blue-700" />
                  <span>{isAr ? 'دليل المعرفة المعتمد' : 'Approved Self-Help Guides'}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setPortalTab('kb')}
                  className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                >
                  {isAr ? 'الكل' : 'All'}
                </button>
              </div>
              <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {approvedArticles.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-500">
                    {isAr
                      ? 'لا توجد نتائج مطابقة.'
                      : 'No approved knowledge articles match your search.'}
                  </div>
                ) : (
                  approvedArticles.slice(0, 6).map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => setReadingArticle(art)}
                      className="w-full text-start px-5 py-3 hover:bg-slate-50 transition-colors cursor-pointer block"
                    >
                      <div className="text-[11px] font-mono text-slate-500">
                        {art.category} · v{art.version || 1}
                      </div>
                      <div className="text-xs font-semibold text-[#0B1120] mt-1">{art.title}</div>
                      <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-2">
                        {art.summary}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </section>
          </div>
        </>
      )}

      {/* MY TICKETS & REQUESTS TAB */}
      {portalTab === 'tickets' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 surface-elevated rounded-xl overflow-hidden bg-white">
            <div className="ops-panel-header">
              <h2 className="font-display text-sm font-bold text-[#0B1120]">
                {isAr ? 'سجل تذاكري' : 'My Submitted Tickets'} ({myTickets.length})
              </h2>
              <button type="button" onClick={onOpenNewTicket} className="ops-btn-primary">
                <Plus className="w-3.5 h-3.5" />
                <span>{t('btn_new_ticket')}</span>
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {myTickets.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No tickets submitted under {activeAgent.email} yet.
                </div>
              ) : (
                myTickets.map((tk) => (
                  <button
                    key={tk.id}
                    type="button"
                    onClick={() => setActiveTicketId(tk.id)}
                    className={`w-full text-start px-5 py-3.5 hover:bg-slate-50 transition-colors cursor-pointer flex items-start justify-between gap-4 ${
                      activeTicket?.id === tk.id ? 'bg-blue-50/50' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-blue-700">
                          {tk.ticketNumber || tk.id}
                        </span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-600">{tk.category}</span>
                      </div>
                      <div className="text-sm font-semibold text-[#0B1120] mt-1">{tk.subject}</div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {priorityLabel(tk.priority)} · Updated {formatRelativeTime(tk.updatedAt)}
                      </div>
                    </div>
                    <div className="text-end shrink-0">
                      <div className="text-xs font-semibold text-[#0B1120]">
                        {statusLabel(tk.status)}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 mt-0.5">
                        {tk.comments.filter((c) => c.visibility === 'public').length} replies
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="lg:col-span-5 surface-elevated rounded-xl overflow-hidden bg-white">
            <div className="ops-panel-header">
              <h2 className="font-display text-sm font-bold text-[#0B1120]">
                {isAr ? 'طلبات الخدمة المقدمة' : 'My Service Catalog Requests'} ({myRequests.length})
              </h2>
            </div>
            <div className="divide-y divide-slate-100">
              {myRequests.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500 space-y-2">
                  <p>No hardware or access requests submitted yet.</p>
                  <button
                    type="button"
                    onClick={() => setPortalTab('services')}
                    className="ops-btn-secondary"
                  >
                    Browse IT Services
                  </button>
                </div>
              ) : (
                myRequests.map((req) => (
                  <div key={req.id} className="px-5 py-3.5 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-emerald-700">{req.id}</span>
                      <span className="font-semibold capitalize text-[#0B1120]">{req.status}</span>
                    </div>
                    <div className="text-sm font-semibold text-[#0B1120]">
                      {req.catalogItemName}
                    </div>
                    <div className="text-slate-500">{req.justification}</div>
                    {req.approvalStages.length > 0 && (
                      <div className="pt-1 flex flex-wrap gap-2 text-[11px] font-mono text-slate-500">
                        {req.approvalStages.map((s) => (
                          <span key={s.id}>
                            {s.stageName}: {s.status}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* SERVICES CATALOG TAB */}
      {portalTab === 'services' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredServices.map((item) => (
            <div
              key={item.id}
              className="surface-elevated rounded-xl p-5 bg-white flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                  <span>{item.category}</span>
                  <span>
                    {item.deliverySlaHours}h SLA · {item.audienceRule || 'All Employees'}
                  </span>
                </div>
                <h3 className="font-display text-base font-bold text-[#0B1120] mt-1.5">
                  {item.name}
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{item.description}</p>
              </div>
              <button
                type="button"
                onClick={() => openCatalogModal(item)}
                className="ops-btn-primary w-full"
              >
                <PackageCheck className="w-3.5 h-3.5" />
                <span>{isAr ? 'تقديم طلب الخدمة' : 'Submit Service Request'}</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* KNOWLEDGE BASE TAB */}
      {portalTab === 'kb' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {approvedArticles.map((art) => (
            <button
              key={art.id}
              type="button"
              onClick={() => setReadingArticle(art)}
              className="surface-elevated card-interactive rounded-xl p-5 bg-white text-start cursor-pointer flex flex-col justify-between gap-3"
            >
              <div>
                <div className="text-[11px] font-mono text-slate-500">
                  {art.category} · v{art.version || 1}
                </div>
                <h3 className="font-display text-base font-bold text-[#0B1120] mt-1.5">
                  {art.title}
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 line-clamp-3 leading-relaxed">
                  {art.summary}
                </p>
              </div>
              <div className="text-xs font-semibold text-blue-700 inline-flex items-center justify-between pt-2 border-t border-slate-100">
                <span>Read Step-by-Step Guide</span>
                <span className="font-mono text-slate-400">{art.helpfulCount} helpful</span>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* MY DEVICES TAB */}
      {portalTab === 'devices' && (
        <div className="surface-elevated rounded-xl overflow-hidden bg-white">
          <div className="ops-panel-header">
            <h2 className="font-display text-sm font-bold text-[#0B1120]">
              {isAr ? 'الأجهزة والأصول المسلمة لي' : 'Hardware & Licenses Assigned to You'}
            </h2>
          </div>
          {myAssets.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No devices or software licenses are currently assigned to {activeAgent.email}.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-start border-collapse">
                <thead>
                  <tr className="ops-table-head">
                    <th className="py-2.5 px-4 text-start">Asset Tag</th>
                    <th className="py-2.5 px-4 text-start">Device / Item</th>
                    <th className="py-2.5 px-4 text-start">Serial</th>
                    <th className="py-2.5 px-4 text-start">Location</th>
                    <th className="py-2.5 px-4 text-end">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {myAssets.map((a) => (
                    <tr key={a.id}>
                      <td className="py-3 px-4 font-mono font-semibold text-[#0B1120]">
                        {a.assetCode || a.id}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#0B1120]">{a.name}</td>
                      <td className="py-3 px-4 font-mono text-slate-600">{a.serialOrTag}</td>
                      <td className="py-3 px-4 text-slate-600">{a.location}</td>
                      <td className="py-3 px-4 text-end font-semibold text-emerald-700">
                        {a.status}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* INLINE TICKET DETAIL, REPLY & CSAT MODAL */}
      {activeTicket && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="ops-panel-header">
              <div>
                <div className="ops-eyebrow">
                  {activeTicket.ticketNumber || activeTicket.id} · {statusLabel(activeTicket.status)}
                </div>
                <h3 className="font-display text-base font-bold text-[#0B1120]">
                  {activeTicket.subject}
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onSelectTicket(activeTicket.id);
                    setActiveTicketId(null);
                  }}
                  className="ops-btn-secondary !py-1.5 !px-3"
                >
                  Open Full View
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTicketId(null)}
                  className="p-1 text-slate-400 hover:text-[#0B1120] cursor-pointer"
                  aria-label="Close ticket drawer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 overflow-y-auto space-y-5 flex-1">
              <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-lg text-xs text-slate-700 leading-relaxed">
                {activeTicket.description}
              </div>

              <div className="space-y-3">
                <div className="text-xs font-bold text-[#0B1120]">Conversation Updates</div>
                {activeTicket.comments.filter((c) => c.visibility === 'public').length === 0 ? (
                  <div className="text-xs text-slate-500 py-3">
                    Waiting for support desk response. Post an update below if you have extra details.
                  </div>
                ) : (
                  activeTicket.comments
                    .filter((c) => c.visibility === 'public')
                    .map((c) => (
                      <div
                        key={c.id}
                        className="p-3.5 border border-slate-200 rounded-lg text-xs space-y-1"
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-500">
                          <span className="font-semibold text-[#0B1120]">{c.authorName}</span>
                          <span className="font-mono">{formatRelativeTime(c.createdAt)}</span>
                        </div>
                        <p className="text-slate-700 whitespace-pre-wrap">{c.body}</p>
                      </div>
                    ))
                )}
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!replyText.trim()) return;
                  setReplyBusy(true);
                  try {
                    await onAddComment(activeTicket.id, 'public', replyText.trim());
                    setReplyText('');
                  } finally {
                    setReplyBusy(false);
                  }
                }}
                className="space-y-2 pt-3 border-t border-slate-100"
              >
                <textarea
                  rows={3}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply or attach extra context for the support engineer..."
                  className="ops-textarea"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={replyBusy || !replyText.trim()}
                    className="ops-btn-primary"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{replyBusy ? 'Sending...' : 'Send Reply'}</span>
                  </button>
                </div>
              </form>

              {(activeTicket.status === 'resolved' || activeTicket.status === 'closed') && (
                <div className="p-4 bg-emerald-50/60 border border-emerald-200 rounded-lg space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-900 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      <span>
                        {activeTicket.csat
                          ? `Rated ${activeTicket.csat.score}/5`
                          : 'Rate Support Experience'}
                      </span>
                    </span>
                  </div>
                  {!activeTicket.csat && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        setCsatBusy(true);
                        try {
                          await onSubmitCsat(activeTicket.id, csatScore, csatNote);
                          setCsatNote('');
                        } finally {
                          setCsatBusy(false);
                        }
                      }}
                      className="space-y-2.5"
                    >
                      <div className="flex items-center gap-1.5">
                        {([1, 2, 3, 4, 5] as const).map((n) => (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setCsatScore(n)}
                            className={`p-1.5 rounded border cursor-pointer ${
                              csatScore >= n
                                ? 'bg-amber-50 border-amber-300 text-amber-600'
                                : 'bg-white border-slate-200 text-slate-300'
                            }`}
                          >
                            <Star className="w-4 h-4 fill-current" />
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={csatNote}
                          onChange={(e) => setCsatNote(e.target.value)}
                          placeholder="Optional feedback comment"
                          className="ops-input flex-1"
                        />
                        <button type="submit" disabled={csatBusy} className="ops-btn-dark">
                          {csatBusy ? 'Saving...' : 'Submit Rating'}
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* INLINE CATALOG REQUEST MODAL */}
      {requestingItem && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setReqBusy(true);
              try {
                await onCreateCatalogRequest({
                  catalogItemId: requestingItem.id,
                  requesterName: activeAgent.name,
                  department: reqDept,
                  formResponses: reqResponses,
                  justification: reqJustification.trim() || 'Standard end-user portal request.',
                });
                setRequestingItem(null);
                setPortalTab('tickets');
              } finally {
                setReqBusy(false);
              }
            }}
            className="bg-white border border-slate-200 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden"
          >
            <div className="ops-panel-header">
              <div>
                <div className="ops-eyebrow">
                  {requestingItem.category} · {requestingItem.deliverySlaHours}h SLA
                </div>
                <h3 className="font-display text-base font-bold text-[#0B1120]">
                  Request: {requestingItem.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRequestingItem(null)}
                className="p-1 text-slate-400 hover:text-[#0B1120] cursor-pointer"
                aria-label="Close service request modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-600 leading-relaxed">{requestingItem.description}</p>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                <input
                  type="text"
                  required
                  value={reqDept}
                  onChange={(e) => setReqDept(e.target.value)}
                  className="ops-input"
                />
              </div>
              {(requestingItem.formFields || []).map((field) => (
                <div key={field.id}>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {field.label}
                  </label>
                  {field.type === 'select' && field.options ? (
                    <select
                      required={field.required}
                      value={reqResponses[field.id] || ''}
                      onChange={(e) =>
                        setReqResponses((prev) => ({...prev, [field.id]: e.target.value}))
                      }
                      className="ops-select"
                    >
                      <option value="">Select an option...</option>
                      {field.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={field.type === 'date' ? 'date' : 'text'}
                      required={field.required}
                      value={reqResponses[field.id] || ''}
                      onChange={(e) =>
                        setReqResponses((prev) => ({...prev, [field.id]: e.target.value}))
                      }
                      placeholder={field.placeholder || ''}
                      className="ops-input"
                    />
                  )}
                </div>
              ))}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Business Justification
                </label>
                <textarea
                  rows={3}
                  required
                  value={reqJustification}
                  onChange={(e) => setReqJustification(e.target.value)}
                  placeholder="Briefly explain why you need this service or hardware..."
                  className="ops-textarea"
                />
              </div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <span className="text-[11px] font-mono text-slate-500 inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                {requestingItem.approvalStages.length > 0
                  ? `${requestingItem.approvalStages.length} approval gate`
                  : 'Auto-provisioned'}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setRequestingItem(null)}
                  className="ops-btn-secondary"
                >
                  Cancel
                </button>
                <button type="submit" disabled={reqBusy} className="ops-btn-primary">
                  {reqBusy ? 'Submitting...' : 'Submit Request'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* INLINE KNOWLEDGE RUNBOOK READER */}
      {readingArticle && (
        <div className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="ops-panel-header">
              <div>
                <div className="ops-eyebrow">
                  {readingArticle.category} · Version {readingArticle.version || 1}
                </div>
                <h3 className="font-display text-base font-bold text-[#0B1120]">
                  {readingArticle.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setReadingArticle(null)}
                className="p-1 text-slate-400 hover:text-[#0B1120] cursor-pointer"
                aria-label="Close knowledge article"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto space-y-4 flex-1 text-sm text-slate-700 leading-relaxed whitespace-pre-wrap">
              <p className="font-medium text-[#0B1120]">{readingArticle.summary}</p>
              <div className="pt-3 border-t border-slate-100">{readingArticle.content}</div>
            </div>
            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={() => onMarkHelpful(readingArticle.id)}
                className="ops-btn-secondary"
              >
                <ThumbsUp className="w-3.5 h-3.5 text-blue-700" />
                <span>Helpful ({readingArticle.helpfulCount})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setReadingArticle(null);
                  onOpenNewTicket();
                }}
                className="ops-btn-primary"
              >
                Still need help? Open Ticket
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
