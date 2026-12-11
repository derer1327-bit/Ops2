import {CheckSquare, Plus, Square} from 'lucide-react';
import {useState} from 'react';
import {formatRelativeTime, priorityLabel} from '../../lib/opslyFormat';
import type {
  Agent,
  AssetItem,
  CorrectiveAction,
  ProblemRecord,
  TicketPriority,
} from '../../types/opsly';

export interface ProblemsPageProps {
  problems: ProblemRecord[];
  agents: Agent[];
  assets: AssetItem[];
  canCreate: boolean;
  canEdit: boolean;
  onCreateProblem: (payload: {
    title: string;
    description: string;
    priority: TicketPriority;
    rootCause: string;
    workaround: string;
    assetId: string | null;
  }) => Promise<void>;
  onUpdateProblem: (id: string, patch: Partial<ProblemRecord>) => Promise<void>;
  onOpenTicket: (ticketId: string) => void;
}

export function ProblemsPage({
  problems,
  agents,
  assets,
  canCreate,
  canEdit,
  onCreateProblem,
  onUpdateProblem,
  onOpenTicket,
}: ProblemsPageProps) {
  const [showNew, setShowNew] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TicketPriority>('high');
  const [rootCause, setRootCause] = useState('');
  const [workaround, setWorkaround] = useState('');
  const [assetId, setAssetId] = useState('');
  const [newActionByProblem, setNewActionByProblem] = useState<Record<string, string>>({});
  const [keDraftByProblem, setKeDraftByProblem] = useState<Record<string, string>>({});

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim()) return;
    await onCreateProblem({
      title: title.trim(),
      description: description.trim(),
      priority,
      rootCause: rootCause.trim(),
      workaround: workaround.trim(),
      assetId: assetId || null,
    });
    setTitle('');
    setDescription('');
    setRootCause('');
    setWorkaround('');
    setShowNew(false);
  }

  async function handleAddCorrectiveAction(problem: ProblemRecord) {
    const actionTitle = (newActionByProblem[problem.id] || '').trim();
    if (!actionTitle) return;
    const nextAction: CorrectiveAction = {
      id: `CA-${Date.now()}`,
      title: actionTitle,
      ownerName: agents.find((a) => a.id === problem.ownerId)?.name || 'IT Engineering',
      dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
      completed: false,
    };
    await onUpdateProblem(problem.id, {
      correctiveActions: [...(problem.correctiveActions || []), nextAction],
    });
    setNewActionByProblem((prev) => ({...prev, [problem.id]: ''}));
  }

  async function handleToggleCorrectiveAction(problem: ProblemRecord, actionId: string) {
    const updated = (problem.correctiveActions || []).map((ca) =>
      ca.id === actionId ? {...ca, completed: !ca.completed} : ca,
    );
    await onUpdateProblem(problem.id, {correctiveActions: updated});
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">ITIL Problem · Known Error DB</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            Problem Management
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Investigate recurring incidents, document root causes, publish known-error records, and track corrective actions.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => setShowNew((p) => !p)}
            className="ops-btn-primary self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            Log Problem
          </button>
        )}
      </div>

      {showNew && canCreate && (
        <form onSubmit={handleSubmit} className="surface-elevated rounded-xl p-5 space-y-3 bg-white">
          <div className="font-display text-sm font-bold text-[#0B1120]">
            New Problem Investigation
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Problem summary..."
              required
              className="ops-input sm:col-span-2"
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TicketPriority)}
              className="ops-select"
            >
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </select>
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Symptom pattern across affected teams..."
            className="ops-textarea"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={rootCause}
              onChange={(e) => setRootCause(e.target.value)}
              placeholder="Suspected or confirmed root cause..."
              className="ops-input"
            />
            <input
              type="text"
              value={workaround}
              onChange={(e) => setWorkaround(e.target.value)}
              placeholder="Temporary workaround for agents..."
              className="ops-input"
            />
          </div>
          <div className="flex items-center justify-between gap-3">
            <select
              value={assetId}
              onChange={(e) => setAssetId(e.target.value)}
              className="ops-select !w-auto"
            >
              <option value="">Affected Asset (Optional)</option>
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.assetCode || a.id} — {a.name}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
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
                Save Problem
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="space-y-4">
        {problems.map((problem) => {
          const owner = agents.find((a) => a.id === problem.ownerId);
          const asset = assets.find((a) => a.id === problem.assetId);
          const actions = problem.correctiveActions || [];
          return (
            <div key={problem.id} className="surface-elevated rounded-xl p-5 space-y-4 bg-white">
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                    <span className="font-mono font-semibold text-[#0B1120]">{problem.id}</span>
                    {problem.knownErrorId && (
                      <>
                        <span>·</span>
                        <span className="font-mono font-semibold text-amber-700">
                          {problem.knownErrorId}
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span className={problem.priority === 'critical' ? 'text-red-700 font-semibold' : ''}>
                      {priorityLabel(problem.priority)} Priority
                    </span>
                    {asset && (
                      <>
                        <span>·</span>
                        <span className="font-mono text-slate-700">
                          {asset.id} ({asset.name})
                        </span>
                      </>
                    )}
                    <span>·</span>
                    <span>Owner: {owner ? owner.name : 'Unassigned'}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">
                      Updated {formatRelativeTime(problem.updatedAt)}
                    </span>
                  </div>
                  <h2 className="font-display text-base font-bold text-[#0B1120] mt-1">
                    {problem.title}
                  </h2>
                  {problem.description && (
                    <p className="text-sm text-slate-600 mt-1">{problem.description}</p>
                  )}
                </div>

                <div className="shrink-0">
                  <select
                    disabled={!canEdit}
                    value={problem.status}
                    onChange={(e) =>
                      onUpdateProblem(problem.id, {
                        status: e.target.value as ProblemRecord['status'],
                      })
                    }
                    className="px-2.5 py-1.5 text-xs font-medium bg-slate-50/70 border border-slate-300/90 rounded-md text-[#0B1120] disabled:opacity-60"
                  >
                    <option value="investigating">Investigating</option>
                    <option value="root_cause">Root Cause Identified</option>
                    <option value="known_error">Known Error</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
                <div>
                  <div className="text-xs font-semibold text-[#0B1120] mb-1">Root Cause Analysis</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{problem.rootCause}</p>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#0B1120] mb-1">Documented Workaround</div>
                  <p className="text-xs text-slate-600 leading-relaxed">{problem.workaround}</p>
                </div>
              </div>

              {/* Known Error ID + Corrective Actions Checklist */}
              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="text-xs font-semibold text-[#0B1120]">Known Error Record</div>
                  {canEdit ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={keDraftByProblem[problem.id] ?? problem.knownErrorId ?? ''}
                        onChange={(e) =>
                          setKeDraftByProblem((prev) => ({...prev, [problem.id]: e.target.value}))
                        }
                        placeholder="e.g., KE-2026-014"
                        className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-md bg-slate-50/70 w-44"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProblem(problem.id, {
                            knownErrorId: (
                              keDraftByProblem[problem.id] ??
                              problem.knownErrorId ??
                              `KE-${problem.id.replace(/\D/g, '') || '100'}`
                            ).trim(),
                            status: 'known_error',
                          })
                        }
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                      >
                        Publish Known Error
                      </button>
                    </div>
                  ) : (
                    <div className="text-xs font-mono text-slate-600">
                      {problem.knownErrorId || 'Not logged as Known Error'}
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#0B1120]">
                    Corrective Actions ({actions.filter((a) => a.completed).length}/{actions.length})
                  </div>
                  {actions.map((ca) => (
                    <button
                      key={ca.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => handleToggleCorrectiveAction(problem, ca.id)}
                      className="w-full text-start flex items-center justify-between gap-2 text-xs py-1 px-2 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-1.5 min-w-0">
                        {ca.completed ? (
                          <CheckSquare className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className={ca.completed ? 'line-through text-slate-400' : 'text-slate-800'}>
                          {ca.title}
                        </span>
                      </span>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0">{ca.dueDate}</span>
                    </button>
                  ))}
                  {canEdit && (
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newActionByProblem[problem.id] || ''}
                        onChange={(e) =>
                          setNewActionByProblem((prev) => ({...prev, [problem.id]: e.target.value}))
                        }
                        placeholder="Add corrective action..."
                        className="flex-1 px-2.5 py-1 text-xs border border-slate-300 rounded-md bg-slate-50/70"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddCorrectiveAction(problem)}
                        className="px-2.5 py-1 text-xs font-semibold text-white bg-[#0B1120] rounded-md cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {problem.linkedTicketIds.length > 0 && (
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs text-slate-600">
                  <span className="font-medium text-slate-700">Linked Incidents:</span>
                  {problem.linkedTicketIds.map((tid) => (
                    <button
                      key={tid}
                      type="button"
                      onClick={() => onOpenTicket(tid)}
                      className="font-mono font-medium text-blue-700 hover:underline cursor-pointer"
                    >
                      {tid}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
