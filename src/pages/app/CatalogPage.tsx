import {CheckSquare, Plus, Square, Users} from 'lucide-react';
import {useState} from 'react';
import {formatRelativeTime} from '../../lib/opslyFormat';
import {normalizeEnterpriseRole} from '../../lib/rbac';
import type {
  Agent,
  AudienceRule,
  CatalogFormField,
  CatalogItem,
  CatalogRequest,
} from '../../types/opsly';

export interface CatalogPageProps {
  catalogItems: CatalogItem[];
  catalogRequests: CatalogRequest[];
  activeAgent: Agent;
  canCreate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  onCreateItem: (payload: Omit<CatalogItem, 'id'>) => Promise<void>;
  onCreateRequest: (payload: {
    catalogItemId: string;
    requesterName: string;
    department: string;
    formResponses: Record<string, string>;
    justification: string;
  }) => Promise<void>;
  onDecideStage: (
    reqId: string,
    stageId: string,
    decision: 'approved' | 'rejected',
  ) => Promise<void>;
  onToggleTask: (reqId: string, taskId: string, completed: boolean) => Promise<void>;
}

export function CatalogPage({
  catalogItems,
  catalogRequests,
  activeAgent,
  canCreate,
  canEdit,
  canApprove,
  onCreateItem,
  onCreateRequest,
  onDecideStage,
  onToggleTask,
}: CatalogPageProps) {
  const [selectedCatalogItem, setSelectedCatalogItem] = useState<CatalogItem | null>(null);
  const [reqName, setReqName] = useState(activeAgent.name);
  const [reqDept, setReqDept] = useState(activeAgent.team);
  const [justification, setJustification] = useState('');
  const [formResponses, setFormResponses] = useState<Record<string, string>>({});

  const [showBuilder, setShowBuilder] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('Access & Identity');
  const [newSlaHours, setNewSlaHours] = useState(12);
  const [newAudience, setNewAudience] = useState<AudienceRule>('All Employees');
  const [newStagesText, setNewStagesText] = useState('Line Manager, Security Owner');
  const [newTasksText, setNewTasksText] = useState(
    'Provision access role\nConfirm login validation with requester',
  );
  const [newDescription, setNewDescription] = useState('');
  const [builderFields, setBuilderFields] = useState<CatalogFormField[]>([
    {
      id: 'fld-1',
      label: 'Target Environment',
      type: 'select',
      required: true,
      options: ['Staging', 'Production'],
    },
  ]);

  function checkAudienceEligible(item: CatalogItem): boolean {
    const role = normalizeEnterpriseRole(activeAgent.roleId);
    if (
      role === 'super_admin' ||
      role === 'itsm_admin' ||
      role === 'it_manager' ||
      role === 'service_desk_manager'
    ) {
      return true;
    }
    const teamLower = activeAgent.team.toLowerCase();
    if (item.audienceRule === 'Managers Only') return false;
    if (item.audienceRule === 'Engineering & Infra') {
      return (
        teamLower.includes('eng') ||
        teamLower.includes('infra') ||
        teamLower.includes('identity') ||
        teamLower.includes('cloud')
      );
    }
    if (item.audienceRule === 'Finance & Ops') {
      return teamLower.includes('fin') || teamLower.includes('ops');
    }
    return true;
  }

  function openOrderForm(item: CatalogItem) {
    setSelectedCatalogItem(item);
    setReqName(activeAgent.name);
    setReqDept(activeAgent.team);
    const initial: Record<string, string> = {};
    for (const fld of item.formFields) {
      initial[fld.label] = fld.type === 'select' && fld.options?.length ? fld.options[0] : '';
    }
    setFormResponses(initial);
  }

  async function handleOrderSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedCatalogItem) return;
    await onCreateRequest({
      catalogItemId: selectedCatalogItem.id,
      requesterName: reqName.trim() || activeAgent.name,
      department: reqDept.trim() || 'Operations',
      formResponses,
      justification: justification.trim() || 'Standard business need.',
    });
    setSelectedCatalogItem(null);
    setJustification('');
    setFormResponses({});
  }

  async function handleCreateOffering(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    const stages = newStagesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const tasks = newTasksText
      .split('\n')
      .map((t) => t.trim())
      .filter(Boolean);

    await onCreateItem({
      name: newName.trim(),
      category: newCategory.trim() || 'General',
      deliverySlaHours: Math.max(1, Number(newSlaHours) || 24),
      audienceRule: newAudience,
      approvalStages: stages,
      fulfilmentTaskTemplates: tasks.length > 0 ? tasks : ['Complete provisioning'],
      formFields: builderFields.filter((f) => f.label.trim()),
      description: newDescription.trim() || 'Standard self-service offering.',
      defaultAssigneeTeam: 'Core Triage',
    });

    setNewName('');
    setNewDescription('');
    setShowBuilder(false);
  }

  function addBuilderField() {
    setBuilderFields((prev) => [
      ...prev,
      {
        id: `fld-${Date.now()}`,
        label: '',
        type: 'text',
        required: true,
        placeholder: 'Enter detail...',
      },
    ]);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Self-Service · Fulfillment</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            Service Catalog
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Configurable service offerings, dynamic intake forms, multi-stage approvals, and fulfillment checklists.
          </p>
        </div>
        {canApprove && (
          <button
            type="button"
            onClick={() => setShowBuilder((p) => !p)}
            className="ops-btn-dark self-start sm:self-auto"
          >
            <Plus className="w-3.5 h-3.5" />
            {showBuilder ? 'Close Offering Builder' : 'Build Catalog Offering'}
          </button>
        )}
      </div>

      {showBuilder && canApprove && (
        <form onSubmit={handleCreateOffering} className="surface-elevated rounded-xl p-5 space-y-4 bg-white">
          <div className="font-display text-sm font-bold text-[#0B1120]">
            Publish Self-Service Offering &amp; Request Form
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              type="text"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Offering name (e.g., AWS Sandbox Account)"
              className="ops-input sm:col-span-2"
            />
            <input
              type="text"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Category"
              className="ops-input"
            />
            <select
              value={newAudience}
              onChange={(e) => setNewAudience(e.target.value as AudienceRule)}
              className="ops-select"
            >
              <option value="All Employees">Audience: All Employees</option>
              <option value="Engineering & Infra">Audience: Engineering &amp; Infra</option>
              <option value="Finance & Ops">Audience: Finance &amp; Ops</option>
              <option value="Managers Only">Audience: Managers Only</option>
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Short offering summary..."
              className="ops-input sm:col-span-2"
            />
            <div className="flex items-center gap-2">
              <label className="text-xs text-slate-600 whitespace-nowrap">Delivery SLA (h):</label>
              <input
                type="number"
                min={1}
                value={newSlaHours}
                onChange={(e) => setNewSlaHours(Number(e.target.value))}
                className="ops-input font-mono tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Approval Stages (comma-separated, leave blank for auto-approval)
              </label>
              <input
                type="text"
                value={newStagesText}
                onChange={(e) => setNewStagesText(e.target.value)}
                className="ops-input"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Fulfilment Tasks Generated on Approval (one per line)
              </label>
              <textarea
                rows={2}
                value={newTasksText}
                onChange={(e) => setNewTasksText(e.target.value)}
                className="ops-textarea"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0B1120]">Request Form Questions</span>
              <button
                type="button"
                onClick={addBuilderField}
                className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
              >
                + Add Form Field
              </button>
            </div>
            {builderFields.map((fld, idx) => (
              <div key={fld.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center">
                <input
                  type="text"
                  value={fld.label}
                  onChange={(e) =>
                    setBuilderFields((prev) =>
                      prev.map((x, i) => (i === idx ? {...x, label: e.target.value} : x)),
                    )
                  }
                  placeholder="Field label..."
                  className="px-2.5 py-1.5 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md"
                />
                <select
                  value={fld.type}
                  onChange={(e) =>
                    setBuilderFields((prev) =>
                      prev.map((x, i) =>
                        i === idx ? {...x, type: e.target.value as CatalogFormField['type']} : x,
                      ),
                    )
                  }
                  className="px-2.5 py-1.5 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md"
                >
                  <option value="text">Text Input</option>
                  <option value="select">Select Dropdown</option>
                  <option value="date">Date Picker</option>
                </select>
                <input
                  type="text"
                  value={fld.options?.join(', ') || ''}
                  disabled={fld.type !== 'select'}
                  onChange={(e) =>
                    setBuilderFields((prev) =>
                      prev.map((x, i) =>
                        i === idx
                          ? {
                              ...x,
                              options: e.target.value
                                .split(',')
                                .map((o) => o.trim())
                                .filter(Boolean),
                            }
                          : x,
                      ),
                    )
                  }
                  placeholder="Options (comma-separated)"
                  className="px-2.5 py-1.5 text-xs bg-slate-50/70 border border-slate-300/90 rounded-md disabled:bg-slate-50"
                />
                <button
                  type="button"
                  onClick={() => setBuilderFields((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-xs text-red-700 hover:underline text-start cursor-pointer"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowBuilder(false)}
              className="ops-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="ops-btn-primary"
            >
              Publish Offering
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {catalogItems.map((item) => {
          const eligible = checkAudienceEligible(item);
          return (
            <div
              key={item.id}
              className="surface-elevated card-interactive rounded-xl p-5 flex flex-col justify-between gap-4 bg-white"
            >
              <div>
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono">
                    {item.id} · {item.category}
                  </span>
                  <span className="inline-flex items-center gap-1 text-slate-600">
                    <Users className="w-3 h-3" />
                    {item.audienceRule}
                  </span>
                </div>
                <h2 className="font-display text-sm font-bold text-[#0B1120] mt-1.5">{item.name}</h2>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{item.description}</p>
                <div className="mt-3 text-[11px] text-slate-500 space-y-0.5">
                  <div>
                    Approvals:{' '}
                    <span className="text-[#0B1120] font-medium">
                      {item.approvalStages.length > 0
                        ? item.approvalStages.join(' → ')
                        : 'Auto-approved'}
                    </span>
                  </div>
                  <div>
                    Fulfilment tasks:{' '}
                    <span className="font-mono text-[#0B1120]">
                      {item.fulfilmentTaskTemplates.length}
                    </span>{' '}
                    · Form questions:{' '}
                    <span className="font-mono text-[#0B1120]">{item.formFields.length}</span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  {item.deliverySlaHours}h SLA
                </span>
                {canCreate && (
                  <button
                    type="button"
                    disabled={!eligible}
                    onClick={() => openOrderForm(item)}
                    className="ops-btn-primary"
                  >
                    {eligible ? 'Request' : `Restricted (${item.audienceRule})`}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {selectedCatalogItem && canCreate && (
        <form
          onSubmit={handleOrderSubmit}
          className="surface-elevated border-blue-200 rounded-xl p-5 space-y-3 bg-white"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-bold text-[#0B1120]">
              Request Offering: {selectedCatalogItem.name}
            </h2>
            <button
              type="button"
              onClick={() => setSelectedCatalogItem(null)}
              className="text-xs text-slate-500 hover:text-[#0B1120] cursor-pointer"
            >
              Cancel
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Employee / Requester Name
              </label>
              <input
                type="text"
                value={reqName}
                onChange={(e) => setReqName(e.target.value)}
                required
                className="ops-input"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Department</label>
              <input
                type="text"
                value={reqDept}
                onChange={(e) => setReqDept(e.target.value)}
                className="ops-input"
              />
            </div>
          </div>

          {selectedCatalogItem.formFields.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              {selectedCatalogItem.formFields.map((fld) => (
                <div key={fld.id}>
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">
                    {fld.label} {fld.required ? '*' : ''}
                  </label>
                  {fld.type === 'select' ? (
                    <select
                      required={fld.required}
                      value={formResponses[fld.label] || ''}
                      onChange={(e) =>
                        setFormResponses((prev) => ({...prev, [fld.label]: e.target.value}))
                      }
                      className="ops-select"
                    >
                      {(fld.options || []).map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      type={fld.type}
                      required={fld.required}
                      placeholder={fld.placeholder}
                      value={formResponses[fld.label] || ''}
                      onChange={(e) =>
                        setFormResponses((prev) => ({...prev, [fld.label]: e.target.value}))
                      }
                      className="ops-input"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Business Justification
            </label>
            <input
              type="text"
              value={justification}
              onChange={(e) => setJustification(e.target.value)}
              placeholder="Explain business reason or timeline..."
              required
              className="ops-input"
            />
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              className="ops-btn-primary"
            >
              Submit Request
            </button>
          </div>
        </form>
      )}

      <div className="surface-elevated rounded-xl divide-y divide-slate-200 overflow-hidden bg-white">
        <div className="ops-panel-header">
          <h2 className="font-display text-sm font-bold text-[#0B1120]">
            Catalog Requests, Approval Stages &amp; Fulfilment Tasks
          </h2>
        </div>
        {catalogRequests.map((req) => (
          <div key={req.id} className="p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-slate-800">{req.id}</span>
                  <span>·</span>
                  <span>{req.requesterName}</span>
                  <span>·</span>
                  <span>{req.department}</span>
                  <span>·</span>
                  <span className="font-medium capitalize text-slate-800">{req.status}</span>
                </div>
                <h3 className="text-sm font-semibold text-slate-900 mt-1">{req.catalogItemName}</h3>
                <p className="text-xs text-slate-600 mt-0.5">{req.justification}</p>
              </div>
              <div className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
                Updated {formatRelativeTime(req.updatedAt)}
              </div>
            </div>

            {Object.keys(req.formResponses || {}).length > 0 && (
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-slate-600 pt-1">
                {Object.entries(req.formResponses).map(([k, v]) => (
                  <div key={k}>
                    <span className="text-slate-500">{k}:</span>{' '}
                    <span className="font-medium text-slate-800">{v}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">Approval Stages</div>
                {req.approvalStages.map((stage) => (
                  <div
                    key={stage.id}
                    className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 border border-slate-200 rounded-md"
                  >
                    <div>
                      <span className="font-medium text-slate-800">{stage.stageName}</span>
                      {stage.status !== 'pending' && (
                        <span
                          className={`ms-2 ${
                            stage.status === 'approved' ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          ({stage.status} by {stage.decidedBy})
                        </span>
                      )}
                    </div>
                    {stage.status === 'pending' && req.status !== 'rejected' && canApprove && (
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onDecideStage(req.id, stage.id, 'approved')}
                          className="px-2 py-0.5 text-[11px] font-medium text-white bg-emerald-700 rounded hover:bg-emerald-800 cursor-pointer"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={() => onDecideStage(req.id, stage.id, 'rejected')}
                          className="px-2 py-0.5 text-[11px] font-medium text-red-700 border border-red-200 rounded hover:bg-red-50 cursor-pointer"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-slate-700">
                  Fulfilment Tasks ({req.fulfilmentTasks.filter((t) => t.completed).length}/
                  {req.fulfilmentTasks.length})
                </div>
                {req.fulfilmentTasks.length === 0 ? (
                  <div className="text-xs text-slate-400 py-2">
                    Tasks automatically generate once all approval stages are signed off.
                  </div>
                ) : (
                  req.fulfilmentTasks.map((task) => (
                    <button
                      key={task.id}
                      type="button"
                      disabled={!canEdit}
                      onClick={() => onToggleTask(req.id, task.id, !task.completed)}
                      className="w-full text-start flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                    >
                      <span className="inline-flex items-center gap-2 min-w-0">
                        {task.completed ? (
                          <CheckSquare className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span
                          className={`truncate ${
                            task.completed ? 'line-through text-slate-400' : 'text-slate-800'
                          }`}
                        >
                          {task.title}
                        </span>
                      </span>
                      {task.completedBy && (
                        <span className="text-[11px] text-slate-400 shrink-0">
                          {task.completedBy}
                        </span>
                      )}
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
