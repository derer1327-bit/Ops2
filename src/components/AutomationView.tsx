import {Check, Copy, MessageSquarePlus, Play, Plus, Trash2, Workflow} from 'lucide-react';
import {useMemo, useState} from 'react';
import type {
  Agent,
  AutomationRule,
  CannedResponse,
  Ticket,
  TicketKind,
  TicketPriority,
} from '../types/opsly';

interface AutomationViewProps {
  rules: AutomationRule[];
  cannedResponses: CannedResponse[];
  tickets: Ticket[];
  teams: string[];
  categories: string[];
  agents: Agent[];
  canCreate: boolean;
  canEdit: boolean;
  canApprove: boolean;
  onCreateRule: (payload: {
    name: string;
    matchKeyword: string;
    matchCategory: string;
    matchKind: TicketKind | 'any';
    actionTeam: string;
    actionPriority?: TicketPriority;
    actionAssigneeId: string | null;
  }) => Promise<void>;
  onToggleRule: (id: string, enabled: boolean) => Promise<void>;
  onDeleteRule: (id: string) => Promise<void>;
  onCreateCannedResponse: (payload: {
    title: string;
    category: string;
    body: string;
  }) => Promise<void>;
  onDeleteCannedResponse: (id: string) => Promise<void>;
}

const FIELD_CLS = 'ops-input';

export function AutomationView({
  rules,
  cannedResponses,
  tickets,
  teams,
  categories,
  agents,
  canCreate,
  canEdit,
  canApprove,
  onCreateRule,
  onToggleRule,
  onDeleteRule,
  onCreateCannedResponse,
  onDeleteCannedResponse,
}: AutomationViewProps) {
  const [section, setSection] = useState<'rules' | 'macros'>('rules');

  // New rule state
  const [ruleName, setRuleName] = useState('');
  const [matchKeyword, setMatchKeyword] = useState('');
  const [matchCategory, setMatchCategory] = useState('any');
  const [matchKind, setMatchKind] = useState<TicketKind | 'any'>('any');
  const [actionTeam, setActionTeam] = useState(teams[0] || 'Core Triage');
  const [actionPriority, setActionPriority] = useState<TicketPriority | ''>('');
  const [actionAssigneeId, setActionAssigneeId] = useState('');
  const [savingRule, setSavingRule] = useState(false);

  // New macro state
  const [macroTitle, setMacroTitle] = useState('');
  const [macroCategory, setMacroCategory] = useState(categories[0] || 'General Support');
  const [macroBody, setMacroBody] = useState('');
  const [savingMacro, setSavingMacro] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [previewRuleId, setPreviewRuleId] = useState<string | null>(null);

  const previewMatches = useMemo(() => {
    if (!previewRuleId) return null;
    const rule = rules.find((r) => r.id === previewRuleId);
    if (!rule) return null;
    const matched = tickets.filter((t) => {
      if (rule.matchKind !== 'any' && rule.matchKind !== t.kind) return false;
      if (
        rule.matchCategory &&
        rule.matchCategory !== 'any' &&
        rule.matchCategory !== t.category
      ) {
        return false;
      }
      if (rule.matchKeyword.trim()) {
        const kw = rule.matchKeyword.trim().toLowerCase();
        const hay = `${t.subject} ${t.description}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
    return {rule, matched};
  }, [previewRuleId, rules, tickets]);

  async function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    if (!ruleName.trim() || savingRule) return;
    setSavingRule(true);
    try {
      await onCreateRule({
        name: ruleName.trim(),
        matchKeyword: matchKeyword.trim(),
        matchCategory,
        matchKind,
        actionTeam,
        actionPriority: actionPriority || undefined,
        actionAssigneeId: actionAssigneeId || null,
      });
      setRuleName('');
      setMatchKeyword('');
      setMatchCategory('any');
      setMatchKind('any');
      setActionPriority('');
      setActionAssigneeId('');
    } finally {
      setSavingRule(false);
    }
  }

  async function handleAddMacro(e: React.FormEvent) {
    e.preventDefault();
    if (!macroTitle.trim() || !macroBody.trim() || savingMacro) return;
    setSavingMacro(true);
    try {
      await onCreateCannedResponse({
        title: macroTitle.trim(),
        category: macroCategory,
        body: macroBody.trim(),
      });
      setMacroTitle('');
      setMacroBody('');
    } finally {
      setSavingMacro(false);
    }
  }

  function handleCopyMacro(item: CannedResponse) {
    navigator.clipboard?.writeText(item.body).catch(() => {});
    setCopiedId(item.id);
    setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1800);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <div className="ops-eyebrow mb-1">Workflows · Routing &amp; Macros</div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1120]">
            Automation &amp; Response Macros
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Automatically route new tickets by keyword, category, and kind, and maintain shared
            reply macros for your service desk.
          </p>
        </div>

        <div className="ops-segmented self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setSection('rules')}
            className={`ops-segmented-btn ${
              section === 'rules' ? 'ops-segmented-btn-active' : ''
            }`}
          >
            Routing Rules ({rules.length})
          </button>
          <button
            type="button"
            onClick={() => setSection('macros')}
            className={`ops-segmented-btn ${
              section === 'macros' ? 'ops-segmented-btn-active' : ''
            }`}
          >
            Canned Macros ({cannedResponses.length})
          </button>
        </div>
      </div>

      {section === 'rules' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-4">
            <div className="surface-elevated rounded-xl divide-y divide-slate-200/80 overflow-hidden">
              {rules.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-500">
                  No routing automation rules configured yet. Create your first rule on the right.
                </div>
              ) : (
                rules.map((rule) => {
                  const assignee = agents.find((a) => a.id === rule.actionAssigneeId);
                  return (
                    <div key={rule.id} className="p-5 sm:p-6 space-y-3.5 bg-white">
                      <div className="flex items-start justify-between gap-4">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs text-slate-500 font-mono tabular-nums">
                            <span className="font-semibold text-slate-700">{rule.id}</span>
                            <span aria-hidden="true">·</span>
                            <span className={rule.enabled ? 'text-emerald-700 font-medium' : 'text-slate-400'}>
                              {rule.enabled ? 'Enabled' : 'Paused'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{rule.runsCount} automatic runs</span>
                          </div>
                          <h2 className="text-sm font-bold text-[#0B1120] flex items-center gap-2">
                            <Workflow className="w-4 h-4 text-blue-700 shrink-0" />
                            <span>{rule.name}</span>
                          </h2>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewRuleId((prev) => (prev === rule.id ? null : rule.id))
                            }
                            className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                          >
                            <Play className="w-3 h-3" />
                            Test Match
                          </button>

                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => onToggleRule(rule.id, !rule.enabled)}
                              className={`px-2.5 py-1.5 text-xs font-medium rounded-md border whitespace-nowrap cursor-pointer ${
                                rule.enabled
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                  : 'border-slate-300 bg-white text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {rule.enabled ? 'Pause' : 'Enable'}
                            </button>
                          )}

                          {canApprove && (
                            <button
                              type="button"
                              onClick={() => onDeleteRule(rule.id)}
                              className="p-1.5 text-slate-400 hover:text-red-700 rounded-md cursor-pointer"
                              aria-label={`Delete ${rule.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                        <div className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg">
                          <div className="font-medium text-slate-500">When Ticket Matches</div>
                          <div className="mt-1 text-[#0B1120]">
                            Kind: <strong className="font-mono">{rule.matchKind}</strong> · Category:{' '}
                            <strong>{rule.matchCategory}</strong>
                            {rule.matchKeyword ? (
                              <>
                                {' '}
                                · Keyword: <strong className="font-mono">"{rule.matchKeyword}"</strong>
                              </>
                            ) : null}
                          </div>
                        </div>

                        <div className="p-3 bg-slate-50/80 border border-slate-200/80 rounded-lg">
                          <div className="font-medium text-slate-500">Automatically Apply</div>
                          <div className="mt-1 text-[#0B1120]">
                            Team: <strong>{rule.actionTeam}</strong>
                            {rule.actionPriority ? ` · Priority: ${rule.actionPriority}` : ''}
                            {assignee ? ` · Assignee: ${assignee.name}` : ''}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {previewMatches && (
              <div className="surface-elevated border-blue-200 rounded-xl p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold text-[#0B1120]">
                    Dry-Run Match Preview: {previewMatches.rule.name}
                  </div>
                  <button
                    type="button"
                    onClick={() => setPreviewRuleId(null)}
                    className="text-xs text-slate-500 hover:text-[#0B1120] cursor-pointer"
                  >
                    Dismiss
                  </button>
                </div>
                <p className="text-xs text-slate-600">
                  Matches <strong className="font-mono">{previewMatches.matched.length}</strong> of{' '}
                  <span className="font-mono">{tickets.length}</span> existing organization tickets:
                </p>
                {previewMatches.matched.length > 0 && (
                  <div className="divide-y divide-slate-100 border-t border-slate-200 pt-2 text-xs">
                    {previewMatches.matched.slice(0, 5).map((t) => (
                      <div key={t.id} className="py-1.5 flex items-center justify-between gap-3">
                        <span className="truncate text-[#0B1120]">
                          <span className="font-mono text-slate-500 me-2">{t.id}</span>
                          {t.subject}
                        </span>
                        <span className="text-slate-500 shrink-0">{t.team}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 surface-elevated rounded-xl p-6">
            <h2 className="text-sm font-bold text-[#0B1120]">Create Routing Rule</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Rules run automatically when any new ticket enters the service desk.
            </p>

            {canCreate ? (
              <form onSubmit={handleAddRule} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Rule Name
                  </label>
                  <input
                    type="text"
                    required
                    value={ruleName}
                    onChange={(e) => setRuleName(e.target.value)}
                    placeholder="e.g. Route billing errors to Finance Ops"
                    className={FIELD_CLS}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Keyword Contains (optional)
                  </label>
                  <input
                    type="text"
                    value={matchKeyword}
                    onChange={(e) => setMatchKeyword(e.target.value)}
                    placeholder="e.g. netsuite, vpn, okta"
                    className={FIELD_CLS}
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ticket Kind
                    </label>
                    <select
                      value={matchKind}
                      onChange={(e) => setMatchKind(e.target.value as TicketKind | 'any')}
                      className={FIELD_CLS}
                    >
                      <option value="any">Any Kind</option>
                      <option value="incident">Incident</option>
                      <option value="request">Request</option>
                      <option value="problem">Problem</option>
                      <option value="change">Change</option>
                      <option value="inquiry">Inquiry</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={matchCategory}
                      onChange={(e) => setMatchCategory(e.target.value)}
                      className={FIELD_CLS}
                    >
                      <option value="any">Any Category</option>
                      {categories.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Assign Target Team
                  </label>
                  <select
                    value={actionTeam}
                    onChange={(e) => setActionTeam(e.target.value)}
                    className={FIELD_CLS}
                  >
                    {teams.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Set Priority
                    </label>
                    <select
                      value={actionPriority}
                      onChange={(e) => setActionPriority(e.target.value as TicketPriority | '')}
                      className={FIELD_CLS}
                    >
                      <option value="">Keep Submitted</option>
                      <option value="critical">Critical</option>
                      <option value="high">High</option>
                      <option value="medium">Medium</option>
                      <option value="low">Low</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Default Owner
                    </label>
                    <select
                      value={actionAssigneeId}
                      onChange={(e) => setActionAssigneeId(e.target.value)}
                      className={FIELD_CLS}
                    >
                      <option value="">Unassigned</option>
                      {agents
                        .filter((a) => a.roleId !== 'viewer')
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingRule}
                  className="ops-btn-primary w-full"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {savingRule ? 'Saving Rule...' : 'Save Routing Rule'}
                </button>
              </form>
            ) : (
              <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600">
                Your role does not allow creating routing rules.
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'macros' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 surface-elevated rounded-xl divide-y divide-slate-200/80 overflow-hidden">
            {cannedResponses.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                No canned response macros saved yet.
              </div>
            ) : (
              cannedResponses.map((macro) => (
                <div key={macro.id} className="p-5 sm:p-6 space-y-2 bg-white">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs font-mono text-slate-400">
                        {macro.id} · {macro.category}
                      </div>
                      <h3 className="text-sm font-bold text-[#0B1120] mt-0.5">
                        {macro.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleCopyMacro(macro)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        {copiedId === macro.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-700" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>

                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onDeleteCannedResponse(macro.id)}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded-md cursor-pointer"
                          aria-label={`Delete ${macro.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed whitespace-pre-line">
                    {macro.body}
                  </p>
                </div>
              ))
            )}
          </div>

          <div className="lg:col-span-4 surface-elevated rounded-xl p-6">
            <h2 className="text-sm font-bold text-[#0B1120] flex items-center gap-2">
              <MessageSquarePlus className="w-4 h-4 text-blue-700" />
              <span>Add Canned Macro</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Immediately available inside every Service Desk ticket reply composer.
            </p>

            {canCreate ? (
              <form onSubmit={handleAddMacro} className="mt-4 space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Macro Title
                  </label>
                  <input
                    type="text"
                    required
                    value={macroTitle}
                    onChange={(e) => setMacroTitle(e.target.value)}
                    placeholder="e.g. Confirm VPN certificate refresh"
                    className={FIELD_CLS}
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={macroCategory}
                    onChange={(e) => setMacroCategory(e.target.value)}
                    className={FIELD_CLS}
                  >
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Reply Text
                  </label>
                  <textarea
                    required
                    rows={5}
                    value={macroBody}
                    onChange={(e) => setMacroBody(e.target.value)}
                    placeholder="Write the standardized agent reply..."
                    className={FIELD_CLS}
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingMacro}
                  className="ops-btn-primary w-full"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {savingMacro ? 'Saving Macro...' : 'Save Canned Macro'}
                </button>
              </form>
            ) : (
              <div className="mt-4 p-3.5 bg-slate-50 border border-slate-200 rounded-md text-xs text-slate-600">
                Your role does not allow creating canned macros.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
