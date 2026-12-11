import {BookOpen, CheckCircle2, GitPullRequest, PackageCheck, ShieldAlert, XCircle} from 'lucide-react';
import {useMemo, useState} from 'react';
import {useI18n} from '../i18n/I18nContext';
import {formatRelativeTime} from '../lib/opslyFormat';
import type {CatalogRequest, ChangeRecord, KnowledgeArticle} from '../types/opsly';

interface ApprovalCenterViewProps {
  catalogRequests: CatalogRequest[];
  changes: ChangeRecord[];
  articles: KnowledgeArticle[];
  canApproveCatalog: boolean;
  canApproveChanges: boolean;
  canApproveKb: boolean;
  onDecideCatalogStage: (reqId: string, stageId: string, decision: 'approved' | 'rejected') => Promise<void>;
  onDecideChangeStage: (
    changeId: string,
    stageId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) => Promise<void>;
  onApproveArticle: (id: string) => Promise<void>;
  onArchiveArticle: (id: string) => Promise<void>;
}

export function ApprovalCenterView({
  catalogRequests,
  changes,
  articles,
  canApproveCatalog,
  canApproveChanges,
  canApproveKb,
  onDecideCatalogStage,
  onDecideChangeStage,
  onApproveArticle,
  onArchiveArticle,
}: ApprovalCenterViewProps) {
  const {lang, t} = useI18n();
  const [filter, setFilter] = useState<'all' | 'requests' | 'changes' | 'kb'>('all');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const pendingRequests = useMemo(
    () =>
      catalogRequests.filter(
        (r) => r.status !== 'rejected' && r.approvalStages.some((s) => s.status === 'pending'),
      ),
    [catalogRequests],
  );

  const pendingChanges = useMemo(
    () =>
      changes.filter(
        (c) => c.status !== 'rejected' && c.approvalStages.some((s) => s.status === 'pending'),
      ),
    [changes],
  );

  const pendingArticles = useMemo(
    () => articles.filter((a) => a.status === 'pending_approval' || a.status === 'draft'),
    [articles],
  );

  const totalPending = pendingRequests.length + pendingChanges.length + pendingArticles.length;

  async function runAction(id: string, fn: () => Promise<void>) {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Governance · CAB &amp; Service Gates</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            {t('page_approvals')}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {lang === 'ar'
              ? 'صندوق الموافقات الموحد لطلبات الخدمة وتغييرات CAB ومقالات قاعدة المعرفة.'
              : 'Centralized approval inbox for service catalog requests, Change Advisory Board gates, and knowledge article sign-offs.'}
          </p>
        </div>

        <div className="ops-segmented self-start sm:self-auto overflow-x-auto">
          {(
            [
              {id: 'all', label: `All (${totalPending})`},
              {id: 'requests', label: `Service Requests (${pendingRequests.length})`},
              {id: 'changes', label: `CAB Changes (${pendingChanges.length})`},
              {id: 'kb', label: `KB Articles (${pendingArticles.length})`},
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`ops-segmented-btn ${
                filter === tab.id ? 'ops-segmented-btn-active' : ''
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {totalPending === 0 && (
        <div className="surface-elevated rounded-xl p-10 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-700 mx-auto" />
          <div className="font-display text-base font-bold text-[#0B1120]">
            Approval queue is clear
          </div>
          <p className="text-xs text-slate-500">
            No pending service requests, change advisory approvals, or draft knowledge articles awaiting review.
          </p>
        </div>
      )}

      {/* Pending Service Catalog Requests */}
      {(filter === 'all' || filter === 'requests') && pendingRequests.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-sm font-bold text-[#0B1120] flex items-center gap-2">
            <PackageCheck className="w-4 h-4 text-blue-700" />
            <span>Service Request Approvals ({pendingRequests.length})</span>
          </h2>
          <div className="space-y-3">
            {pendingRequests.map((req) => (
              <div key={req.id} className="surface-elevated rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {req.id} · {req.department} · {formatRelativeTime(req.createdAt)}
                    </div>
                    <h3 className="font-display text-base font-bold text-[#0B1120] mt-0.5">
                      {req.catalogItemName}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Requester: <strong>{req.requesterName}</strong> ({req.requesterEmail}) —{' '}
                      {req.justification}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                  {req.approvalStages.map((stage) => (
                    <div
                      key={stage.id}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50/40"
                    >
                      <div>
                        <span className="font-semibold text-[#0B1120]">{stage.stageName}</span>
                        <span className="text-slate-500 ms-2">({stage.roleRequired})</span>
                        {stage.status !== 'pending' && (
                          <span className="ms-2 text-emerald-700 font-medium">
                            {stage.status} by {stage.decidedBy}
                          </span>
                        )}
                      </div>
                      {stage.status === 'pending' &&
                        (canApproveCatalog ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              disabled={busyId === stage.id}
                              onClick={() =>
                                runAction(stage.id, () =>
                                  onDecideCatalogStage(req.id, stage.id, 'approved'),
                                )
                              }
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === stage.id}
                              onClick={() =>
                                runAction(stage.id, () =>
                                  onDecideCatalogStage(req.id, stage.id, 'rejected'),
                                )
                              }
                              className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400 inline-flex items-center gap-1">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Approver role required
                          </span>
                        ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pending CAB Change Approvals */}
      {(filter === 'all' || filter === 'changes') && pendingChanges.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-sm font-bold text-[#0B1120] flex items-center gap-2">
            <GitPullRequest className="w-4 h-4 text-blue-700" />
            <span>Change Advisory Board (CAB) Gates ({pendingChanges.length})</span>
          </h2>
          <div className="space-y-3">
            {pendingChanges.map((chg) => (
              <div key={chg.id} className="surface-elevated rounded-xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-mono text-slate-500">
                      {chg.id} · {chg.changeType.toUpperCase()} · {chg.risk.toUpperCase()} Risk ·{' '}
                      {chg.scheduledWindow}
                    </div>
                    <h3 className="font-display text-base font-bold text-[#0B1120] mt-0.5">
                      {chg.title}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Requested by {chg.requesterName} · {chg.impactAnalysis || chg.description}
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                  {chg.approvalStages.map((stage) => (
                    <div
                      key={stage.id}
                      className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50/40"
                    >
                      <div>
                        <span className="font-semibold text-[#0B1120]">{stage.stageName}</span>
                        <span className="text-slate-500 ms-2">({stage.roleRequired})</span>
                      </div>
                      {stage.status === 'pending' &&
                        (canApproveChanges ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={notes[stage.id] || ''}
                              onChange={(e) =>
                                setNotes((prev) => ({...prev, [stage.id]: e.target.value}))
                              }
                              placeholder="CAB note..."
                              className="px-2.5 py-1 text-xs bg-white border border-slate-300 rounded-md w-40"
                            />
                            <button
                              type="button"
                              disabled={busyId === stage.id}
                              onClick={() =>
                                runAction(stage.id, () =>
                                  onDecideChangeStage(chg.id, stage.id, 'approved', notes[stage.id]),
                                )
                              }
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Approve
                            </button>
                            <button
                              type="button"
                              disabled={busyId === stage.id}
                              onClick={() =>
                                runAction(stage.id, () =>
                                  onDecideChangeStage(chg.id, stage.id, 'rejected', notes[stage.id]),
                                )
                              }
                              className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" />
                              Reject
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">CAB Approver required</span>
                        ))}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pending Knowledge Base Articles */}
      {(filter === 'all' || filter === 'kb') && pendingArticles.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-display text-sm font-bold text-[#0B1120] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-blue-700" />
            <span>Knowledge Base Governance ({pendingArticles.length})</span>
          </h2>
          <div className="space-y-3">
            {pendingArticles.map((art) => (
              <div
                key={art.id}
                className="surface-elevated rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div>
                  <div className="text-xs font-mono text-slate-500">
                    {art.id} · {art.category} · v{art.version || 1} · {art.status || 'draft'}
                  </div>
                  <h3 className="font-display text-base font-bold text-[#0B1120] mt-0.5">
                    {art.title}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">{art.summary}</p>
                </div>
                {canApproveKb && (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyId === art.id}
                      onClick={() => runAction(art.id, () => onApproveArticle(art.id))}
                      className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 cursor-pointer"
                    >
                      Approve &amp; Publish
                    </button>
                    <button
                      type="button"
                      disabled={busyId === art.id}
                      onClick={() => runAction(art.id, () => onArchiveArticle(art.id))}
                      className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      Archive
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
