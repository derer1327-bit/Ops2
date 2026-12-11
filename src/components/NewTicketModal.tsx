import {AlertTriangle, X} from 'lucide-react';
import {useEffect, useState} from 'react';
import {calculateItilPriority} from '../lib/rbac';
import type {
  Agent,
  AssetItem,
  TicketImpact,
  TicketKind,
  TicketPriority,
  TicketUrgency,
} from '../types/opsly';

interface DuplicateCandidate {
  id: string;
  ticketNumber: string;
  subject: string;
  status: string;
  priority: string;
  category: string;
}

interface NewTicketModalProps {
  open: boolean;
  agents: Agent[];
  assets: AssetItem[];
  teams: string[];
  categories: string[];
  onApiFetch?: (url: string, init?: RequestInit) => Promise<Response>;
  onClose: () => void;
  onCreate: (payload: {
    subject: string;
    description: string;
    kind: TicketKind;
    category: string;
    team: string;
    queue: string;
    priority: TicketPriority;
    impact: TicketImpact;
    urgency: TicketUrgency;
    department: string;
    requesterName: string;
    requesterEmail: string;
    assigneeId: string | null;
    assetId: string | null;
    channel: 'Portal' | 'Email' | 'Slack' | 'API';
  }) => Promise<void>;
}

export function NewTicketModal({
  open,
  agents,
  assets,
  teams,
  categories,
  onApiFetch,
  onClose,
  onCreate,
}: NewTicketModalProps) {
  const defaultTeam = teams[0] || 'Core Triage';
  const defaultCategory = categories[0] || 'General Support';

  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<TicketKind>('incident');
  const [category, setCategory] = useState(defaultCategory);
  const [team, setTeam] = useState(defaultTeam);
  const [impact, setImpact] = useState<TicketImpact>('user');
  const [urgency, setUrgency] = useState<TicketUrgency>('medium');
  const [priority, setPriority] = useState<TicketPriority>('medium');
  const [department, setDepartment] = useState('Engineering');
  const [requesterName, setRequesterName] = useState('');
  const [requesterEmail, setRequesterEmail] = useState('');
  const [assigneeId, setAssigneeId] = useState<string>('');
  const [assetId, setAssetId] = useState<string>('');
  const [channel, setChannel] = useState<'Portal' | 'Email' | 'Slack' | 'API'>('Portal');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [duplicates, setDuplicates] = useState<DuplicateCandidate[]>([]);

  useEffect(() => {
    if (open) {
      if (teams.length > 0 && !teams.includes(team)) setTeam(teams[0]);
      if (categories.length > 0 && !categories.includes(category)) setCategory(categories[0]);
    }
  }, [open, teams, categories, team, category]);

  useEffect(() => {
    setPriority(calculateItilPriority(impact, urgency));
  }, [impact, urgency]);

  useEffect(() => {
    if (!open || !onApiFetch || subject.trim().length < 3) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await onApiFetch(`/api/tickets/duplicates?q=${encodeURIComponent(subject.trim())}`);
        if (res.ok) {
          const data = (await res.json()) as {duplicates: DuplicateCandidate[]};
          setDuplicates(data.duplicates || []);
        }
      } catch {
        // non-blocking
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [open, subject, onApiFetch]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!subject.trim()) {
      setError('Please enter a ticket subject.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onCreate({
        subject: subject.trim(),
        description: description.trim(),
        kind,
        category,
        team,
        queue: team,
        priority,
        impact,
        urgency,
        department: department.trim() || 'General',
        requesterName: requesterName.trim() || 'Internal Employee',
        requesterEmail: requesterEmail.trim() || 'employee@company.internal',
        assigneeId: assigneeId || null,
        assetId: assetId || null,
        channel,
      });
      setSubject('');
      setDescription('');
      setRequesterName('');
      setRequesterEmail('');
      setDuplicates([]);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create ticket.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-ticket-title"
    >
      <div className="surface-elevated rounded-xl w-full max-w-xl shadow-2xl overflow-hidden max-h-[92vh] overflow-y-auto page-enter bg-white">
        <div className="ops-panel-header">
          <div>
            <div className="ops-eyebrow mb-0.5">Service Desk · Intake</div>
            <h2 id="new-ticket-title" className="font-display text-sm font-bold text-[#0B1120]">
              Create Support Ticket / Incident
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-[#0B1120] hover:bg-slate-200/70 rounded-md transition-colors cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g., Unable to authenticate with EU VPN gateway"
              className="ops-input"
              required
            />
          </div>

          {duplicates.length > 0 && (
            <div className="p-3 bg-amber-50/80 border border-amber-200 rounded-lg space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-800">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>Potential Duplicate Incidents Detected ({duplicates.length})</span>
              </div>
              <div className="space-y-1 text-xs text-amber-900">
                {duplicates.map((dup) => (
                  <div key={dup.id} className="flex items-center justify-between gap-2">
                    <span className="truncate">
                      <span className="font-mono font-semibold">{dup.ticketNumber}</span> · {dup.subject}
                    </span>
                    <span className="font-mono text-[11px] uppercase shrink-0">
                      {dup.priority} · {dup.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Type</label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as TicketKind)}
                className="ops-select"
              >
                <option value="incident">Incident</option>
                <option value="request">Request</option>
                <option value="problem">Problem</option>
                <option value="change">Change</option>
                <option value="inquiry">Inquiry</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Impact (ITIL)</label>
              <select
                value={impact}
                onChange={(e) => setImpact(e.target.value as TicketImpact)}
                className="ops-select"
              >
                <option value="user">Single User</option>
                <option value="department">Department</option>
                <option value="enterprise">Enterprise-Wide</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Urgency (ITIL)</label>
              <select
                value={urgency}
                onChange={(e) => setUrgency(e.target.value as TicketUrgency)}
                className="ops-select"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Calculated Priority
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as TicketPriority)}
                className="ops-select font-semibold"
              >
                <option value="critical">P1 · Critical</option>
                <option value="high">P2 · High</option>
                <option value="medium">P3 · Medium</option>
                <option value="low">P4 · Low</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Intake Channel</label>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as 'Portal' | 'Email' | 'Slack' | 'API')}
                className="ops-select"
              >
                <option value="Portal">Portal</option>
                <option value="Slack">Slack</option>
                <option value="Email">Email</option>
                <option value="API">API</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="ops-select"
              >
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Routing Team</label>
              <select
                value={team}
                onChange={(e) => setTeam(e.target.value)}
                className="ops-select"
              >
                {teams.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Requester Name</label>
              <input
                type="text"
                value={requesterName}
                onChange={(e) => setRequesterName(e.target.value)}
                placeholder="Jordan Blake"
                className="ops-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Requester Email</label>
              <input
                type="email"
                value={requesterEmail}
                onChange={(e) => setRequesterEmail(e.target.value)}
                placeholder="jordan.b@company.internal"
                className="ops-input"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
              <input
                type="text"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Engineering"
                className="ops-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Assign Agent</label>
              <select
                value={assigneeId}
                onChange={(e) => setAssigneeId(e.target.value)}
                className="ops-select"
              >
                <option value="">Unassigned (Triage Queue)</option>
                {agents.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.team})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Linked Asset (Optional)</label>
              <select
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
                className="ops-select"
              >
                <option value="">None</option>
                {assets.map((asset) => (
                  <option key={asset.id} value={asset.id}>
                    {asset.assetCode || asset.id} — {asset.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Include reproduction steps, affected services, or business impact..."
              className="ops-textarea"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="ops-btn-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="ops-btn-primary"
            >
              {submitting ? 'Creating...' : 'Create Ticket'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
