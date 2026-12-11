import {Calendar, CheckCircle2, Lock, Plus, ShieldAlert, XCircle} from 'lucide-react';
import {useState} from 'react';
import {formatRelativeTime} from '../../lib/opslyFormat';
import type {Agent, AssetItem, ChangeRecord, ProblemRecord} from '../../types/opsly';

export interface ChangesPageProps {
  changes: ChangeRecord[];
  problems: ProblemRecord[];
  agents: Agent[];
  assets: AssetItem[];
  canCreate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  onCreateChange: (payload: {
    title: string;
    description: string;
    implementationPlan: string;
    rollbackPlan: string;
    impactAnalysis?: string;
    affectedServices?: string[];
    changeType: ChangeRecord['changeType'];
    risk: ChangeRecord['risk'];
    scheduledWindow: string;
    linkedProblemIds: string[];
    assetId: string | null;
  }) => Promise<void>;
  onUpdateChange: (id: string, patch: Partial<ChangeRecord>) => Promise<void>;
  onDecideStage: (
    changeId: string,
    stageId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) => Promise<void>;
}

export function ChangesPage({
  changes,
  problems,
  assets,
  canCreate,
  canEdit,
  canApprove,
  onCreateChange,
  onUpdateChange,
  onDecideStage,
}: ChangesPageProps) {
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('list');
  const [showNew, setShowNew] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [impactAnalysis, setImpactAnalysis] = useState('');
  const [affectedServicesText, setAffectedServicesText] = useState('');
  const [implementationPlan, setImplementationPlan] = useState('');
  const [rollbackPlan, setRollbackPlan] = useState('');
  const [changeType, setChangeType] = useState<ChangeRecord['changeType']>('normal');
  const [risk, setRisk] = useState<ChangeRecord['risk']>('medium');
  const [scheduledWindow, setScheduledWindow] = useState('2026-12-14 02:00-03:00 UTC');
  const [assetId, setAssetId] = useState('');
  const [linkedProblemIds, setLinkedProblemIds] = useState<string[]>([]);

  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [draftImpl, setDraftImpl] = useState('');
  const [draftRollback, setDraftRollback] = useState('');
  const [stageNotes, setStageNotes] = useState<Record<string, string>>({});
  const [pirDrafts, setPirDrafts] = useState<Record<string, string>>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || !implementationPlan.trim() || !rollbackPlan.trim()) return;
    const affectedServices = affectedServicesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    await onCreateChange({
      title: title.trim(),
      description: description.trim(),
      implementationPlan: implementationPlan.trim(),
      rollbackPlan: rollbackPlan.trim(),
      impactAnalysis: impactAnalysis.trim() || undefined,
      affectedServices,
      changeType,
      risk,
      scheduledWindow: scheduledWindow.trim(),
      linkedProblemIds,
      assetId: assetId || null,
    });
    setTitle('');
    setDescription('');
    setImpactAnalysis('');
    setAffectedServicesText('');
    setImplementationPlan('');
    setRollbackPlan('');
    setLinkedProblemIds([]);
    setShowNew(false);
  }

  function startEditingPlan(chg: ChangeRecord) {
    setEditingPlanId(chg.id);
    setDraftImpl(chg.implementationPlan);
    setDraftRollback(chg.rollbackPlan);
  }

  async function saveEditedPlan(id: string) {
    await onUpdateChange(id, {
      implementationPlan: draftImpl,
      rollbackPlan: draftRollback,
    });
    setEditingPlanId(null);
  }

  const calendarChanges = [...changes].sort((a, b) =>
    a.scheduledWindow.localeCompare(b.scheduledWindow),
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Change Advisory · Releases</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            Change Management &amp; CAB
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Standard, Normal, and Emergency changes with impact analysis, rollback plans, CAB gates, maintenance calendar, and PIR.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="ops-segmented">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`ops-segmented-btn ${
                viewMode === 'list' ? 'ops-segmented-btn-active' : ''
              }`}
            >
              Change Requests ({changes.length})
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`ops-segmented-btn inline-flex items-center gap-1.5 ${
                viewMode === 'calendar' ? 'ops-segmented-btn-active' : ''
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              Maintenance Calendar
            </button>
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={() => setShowNew((p) => !p)}
              className="ops-btn-primary"
            >
              <Plus className="w-3.5 h-3.5" />
              Raise Change
            </button>
          )}
        </div>
      </div>

      {!canApprove && (
        <div className="bg-amber-50/80 border border-amber-200/90 rounded-xl px-4 py-3 text-xs text-amber-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            Approval stage decisions are restricted for your active role in the Permission Matrix.
          </span>
        </div>
      )}

      {showNew && canCreate && (
        <form onSubmit={handleSubmit} className="surface-elevated rounded-xl p-5 space-y-3 bg-white">
          <div className="font-display text-sm font-bold text-[#0B1120]">Raise New Change Request</div>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Change title..."
            required
            className="ops-input"
          />
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <select
              value={changeType}
              onChange={(e) => setChangeType(e.target.value as ChangeRecord['changeType'])}
              className="ops-select"
            >
              <option value="standard">Standard (Pre-Approved)</option>
              <option value="normal">Normal (Multi-Stage CAB)</option>
              <option value="emergency">Emergency</option>
            </select>
            <select
              value={risk}
              onChange={(e) => setRisk(e.target.value as ChangeRecord['risk'])}
              className="ops-select"
            >
              <option value="low">Low Risk</option>
              <option value="medium">Medium Risk</option>
              <option value="high">High Risk</option>
            </select>
            <input
              type="text"
              value={scheduledWindow}
              onChange={(e) => setScheduledWindow(e.target.value)}
              placeholder="Planned window (UTC)"
              className="ops-input font-mono"
            />
            <select
              value={assetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="ops-select"
            >
              <option value="">Target Asset (Optional)</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode || a.id} — {a.name}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Business justification & scope..."
              className="ops-input"
            />
            <input
              type="text"
              value={affectedServicesText}
              onChange={(e) => setAffectedServicesText(e.target.value)}
              placeholder="Affected services (comma-separated, e.g. Okta SSO, VPN)"
              className="ops-input"
            />
          </div>
          <input
            type="text"
            value={impactAnalysis}
            onChange={(e) => setImpactAnalysis(e.target.value)}
            placeholder="Impact analysis (expected downtime, user blast radius)..."
            className="ops-input"
          />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Implementation Plan (Required)
              </label>
              <textarea
                rows={3}
                required
                value={implementationPlan}
                onChange={(e) => setImplementationPlan(e.target.value)}
                placeholder="1. Step-by-step rollout procedure..."
                className="ops-textarea"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Rollback Plan (Required)
              </label>
              <textarea
                rows={3}
                required
                value={rollbackPlan}
                onChange={(e) => setRollbackPlan(e.target.value)}
                placeholder="Exact revert steps if verification fails..."
                className="ops-textarea"
              />
            </div>
          </div>

          {problems.length > 0 && (
            <div>
              <div className="text-[11px] font-medium text-slate-600 mb-1.5">
                Link Problems This Change Resolves
              </div>
              <div className="flex flex-wrap gap-3">
                {problems.map((prb) => (
                  <label
                    key={prb.id}
                    className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={linkedProblemIds.includes(prb.id)}
                      onChange={(e) =>
                        setLinkedProblemIds((prev) =>
                          e.target.checked ? [...prev, prb.id] : prev.filter((id) => id !== prb.id),
                        )
                      }
                    />
                    <span className="font-mono font-medium">{prb.id}</span>
                    <span className="truncate max-w-[220px]">{prb.title}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowNew(false)}
              className="ops-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="ops-btn-primary"
            >
              Submit for Approval
            </button>
          </div>
        </form>
      )}

      {viewMode === 'calendar' ? (
        <div className="surface-elevated rounded-xl overflow-hidden bg-white">
          <div className="ops-panel-header">
            <h2 className="font-display text-sm font-bold text-[#0B1120] flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-700" />
              Scheduled Maintenance &amp; Release Windows
            </h2>
            <span className="text-xs text-slate-500 font-mono">All times UTC</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead className="ops-table-head">
                <tr>
                  <th className="py-2.5 px-4 text-start">Scheduled Window</th>
                  <th className="py-2.5 px-3 text-start">Change ID</th>
                  <th className="py-2.5 px-3 text-start">Title &amp; Affected Services</th>
                  <th className="py-2.5 px-3 text-start">Type / Risk</th>
                  <th className="py-2.5 px-4 text-end">CAB Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {calendarChanges.map((chg) => (
                  <tr key={chg.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono font-semibold text-[#0B1120] whitespace-nowrap">
                      {chg.scheduledWindow}
                    </td>
                    <td className="py-3 px-3 font-mono text-blue-700 font-semibold whitespace-nowrap">
                      {chg.id}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-semibold text-[#0B1120]">{chg.title}</div>
                      {chg.affectedServices && chg.affectedServices.length > 0 && (
                        <div className="text-[11px] text-slate-500">
                          Services: {chg.affectedServices.join(', ')}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 capitalize">
                      {chg.changeType} ·{' '}
                      <span
                        className={
                          chg.risk === 'high'
                            ? 'text-red-700 font-semibold'
                            : chg.risk === 'medium'
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-600'
                        }
                      >
                        {chg.risk} risk
                      </span>
                    </td>
                    <td className="py-3 px-4 text-end capitalize font-semibold">
                      <span
                        className={
                          chg.status === 'approved' || chg.status === 'implemented'
                            ? 'text-emerald-700'
                            : chg.status === 'rejected'
                              ? 'text-red-700'
                              : 'text-amber-700'
                        }
                      >
                        {chg.status.replace('_', ' ')}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {changes.map((chg) => {
            const asset = assets.find((a) => a.id === chg.assetId);
            const isEditingThis = editingPlanId === chg.id;
            return (
              <div key={chg.id} className="surface-elevated rounded-xl p-5 space-y-4 bg-white">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-[#0B1120]">{chg.id}</span>
                      <span>·</span>
                      <span className="capitalize">{chg.changeType} Change</span>
                      <span>·</span>
                      <span
                        className={
                          chg.risk === 'high'
                            ? 'text-red-700 font-semibold'
                            : chg.risk === 'medium'
                              ? 'text-amber-700 font-medium'
                              : 'text-slate-600'
                        }
                      >
                        {chg.risk.toUpperCase()} Risk
                      </span>
                      <span>·</span>
                      <span className="font-mono">{chg.scheduledWindow}</span>
                      {asset && (
                        <>
                          <span>·</span>
                          <span className="font-mono text-slate-700">
                            {asset.id} ({asset.name})
                          </span>
                        </>
                      )}
                    </div>
                    <h2 className="font-display text-base font-bold text-[#0B1120] mt-1">
                      {chg.title}
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Requested by {chg.requesterName} · Status:{' '}
                      <span className="font-semibold text-[#0B1120] capitalize">
                        {chg.status.replace('_', ' ')}
                      </span>
                      {chg.planLocked && (
                        <span className="inline-flex items-center gap-1 ms-2 text-emerald-700 font-medium">
                          <Lock className="w-3 h-3" />
                          Approved plan locked &amp; immutable
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!chg.planLocked && canEdit && !isEditingThis && (
                      <button
                        type="button"
                        onClick={() => startEditingPlan(chg)}
                        className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300/90 rounded-md hover:bg-slate-50 cursor-pointer"
                      >
                        Edit Plans
                      </button>
                    )}
                    {(chg.status === 'approved' || chg.status === 'scheduled') && canEdit && (
                      <button
                        type="button"
                        onClick={() => onUpdateChange(chg.id, {status: 'implemented'})}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 cursor-pointer"
                      >
                        Mark Implemented
                      </button>
                    )}
                  </div>
                </div>

                {(chg.impactAnalysis || (chg.affectedServices && chg.affectedServices.length > 0)) && (
                  <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-lg text-xs text-slate-700 space-y-1">
                    {chg.impactAnalysis && (
                      <div>
                        <strong className="text-[#0B1120]">Impact Analysis:</strong>{' '}
                        {chg.impactAnalysis}
                      </div>
                    )}
                    {chg.affectedServices && chg.affectedServices.length > 0 && (
                      <div>
                        <strong className="text-[#0B1120]">Affected Services:</strong>{' '}
                        <span className="font-mono">{chg.affectedServices.join(', ')}</span>
                      </div>
                    )}
                  </div>
                )}

                {isEditingThis ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Implementation Plan
                      </label>
                      <textarea
                        rows={3}
                        value={draftImpl}
                        onChange={(e) => setDraftImpl(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Rollback Plan
                      </label>
                      <textarea
                        rows={3}
                        value={draftRollback}
                        onChange={(e) => setDraftRollback(e.target.value)}
                        className="w-full px-3 py-2 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120]"
                      />
                    </div>
                    <div className="md:col-span-2 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingPlanId(null)}
                        className="px-3 py-1.5 text-xs text-slate-600 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => saveEditedPlan(chg.id)}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0B1120] rounded-md hover:bg-slate-800 cursor-pointer"
                      >
                        Save Plans
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600 pt-3 border-t border-slate-100">
                    <div>
                      <div className="font-semibold text-[#0B1120] mb-1 flex items-center gap-1.5">
                        <span>Implementation Plan</span>
                        {chg.planLocked && <Lock className="w-3 h-3 text-slate-400" />}
                      </div>
                      <p className="whitespace-pre-line leading-relaxed">{chg.implementationPlan}</p>
                    </div>
                    <div>
                      <div className="font-semibold text-[#0B1120] mb-1 flex items-center gap-1.5">
                        <span>Rollback Plan</span>
                        {chg.planLocked && <Lock className="w-3 h-3 text-slate-400" />}
                      </div>
                      <p className="whitespace-pre-line leading-relaxed">{chg.rollbackPlan}</p>
                    </div>
                  </div>
                )}

                {chg.status === 'implemented' && (
                  <div className="pt-3 border-t border-slate-100 space-y-2 text-xs">
                    <div className="font-semibold text-[#0B1120]">
                      Post-Implementation Review (PIR)
                    </div>
                    {chg.postImplementationReview ? (
                      <p className="text-slate-700 bg-emerald-50/60 border border-emerald-200 rounded-md p-2.5">
                        {chg.postImplementationReview}
                      </p>
                    ) : canEdit ? (
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={pirDrafts[chg.id] || ''}
                          onChange={(e) =>
                            setPirDrafts((prev) => ({...prev, [chg.id]: e.target.value}))
                          }
                          placeholder="Document post-implementation verification & lessons learned..."
                          className="flex-1 px-2.5 py-1.5 border border-slate-300 rounded-md"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateChange(chg.id, {
                              postImplementationReview: pirDrafts[chg.id]?.trim(),
                            })
                          }
                          className="px-3 py-1.5 font-semibold text-white bg-emerald-700 rounded-md cursor-pointer"
                        >
                          Record PIR
                        </button>
                      </div>
                    ) : (
                      <div className="text-slate-400">Pending post-implementation review note.</div>
                    )}
                  </div>
                )}

                {chg.linkedProblemIds.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-medium text-slate-700">Fixes Problems:</span>
                    {chg.linkedProblemIds.map((pid) => {
                      const prb = problems.find((p) => p.id === pid);
                      return (
                        <span key={pid} className="font-mono text-blue-700 font-medium">
                          {pid}
                          {prb ? ` (${prb.title})` : ''}
                        </span>
                      );
                    })}
                  </div>
                )}

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <div className="text-xs font-semibold text-[#0B1120]">Approval Stages</div>
                  <div className="divide-y divide-slate-100 border border-slate-200/90 rounded-lg overflow-hidden">
                    {chg.approvalStages.map((stage) => (
                      <div
                        key={stage.id}
                        className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs bg-slate-50/40"
                      >
                        <div>
                          <div className="font-semibold text-[#0B1120]">
                            {stage.stageName}{' '}
                            <span className="text-slate-400 font-normal">
                              ({stage.roleRequired})
                            </span>
                          </div>
                          {stage.status !== 'pending' ? (
                            <div className="text-slate-600 mt-0.5">
                              <span
                                className={
                                  stage.status === 'approved'
                                    ? 'text-emerald-700 font-semibold'
                                    : 'text-red-700 font-semibold'
                                }
                              >
                                {stage.status === 'approved' ? 'Approved' : 'Rejected'}
                              </span>{' '}
                              by {stage.decidedBy}
                              {stage.decidedAt ? ` · ${formatRelativeTime(stage.decidedAt)}` : ''}
                              {stage.decisionNote ? ` — "${stage.decisionNote}"` : ''}
                            </div>
                          ) : (
                            <div className="text-slate-500 mt-0.5">Awaiting stage decision</div>
                          )}
                        </div>

                        {stage.status === 'pending' && chg.status !== 'rejected' && canApprove && (
                          <div className="flex flex-wrap items-center gap-2">
                            <input
                              type="text"
                              value={stageNotes[stage.id] || ''}
                              onChange={(e) =>
                                setStageNotes((prev) => ({...prev, [stage.id]: e.target.value}))
                              }
                              placeholder="Decision note..."
                              className="px-2.5 py-1 text-xs bg-white border border-slate-300/90 rounded-md w-40"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                onDecideStage(chg.id, stage.id, 'approved', stageNotes[stage.id])
                              }
                              className="px-2.5 py-1 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Approve
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onDecideStage(chg.id, stage.id, 'rejected', stageNotes[stage.id])
                              }
                              className="px-2.5 py-1 text-xs font-medium text-red-700 border border-red-200 rounded-md hover:bg-red-50 inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3 h-3" />
                              Reject
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
