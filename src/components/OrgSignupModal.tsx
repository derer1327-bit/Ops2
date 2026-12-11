import {Building2, Link2, X} from 'lucide-react';
import {useEffect, useState} from 'react';
import type {PlanTierId, RoleId} from '../types/opsly';

interface InvitePreview {
  id: string;
  orgId: string;
  orgName: string;
  roleId: RoleId;
  team: string;
  invitedBy: string;
  accepted: boolean;
}

interface OrgSignupModalProps {
  open: boolean;
  initialMode: 'signup' | 'accept_invite';
  initialInviteToken?: string;
  signedInEmail?: string;
  onClose: () => void;
  onSignupOrg: (payload: {orgName: string; planId: PlanTierId}) => Promise<void>;
  onAcceptInvite: (payload: {
    token: string;
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
}

export function OrgSignupModal({
  open,
  initialMode,
  initialInviteToken,
  signedInEmail,
  onClose,
  onSignupOrg,
  onAcceptInvite,
}: OrgSignupModalProps) {
  const [mode, setMode] = useState<'signup' | 'accept_invite'>(initialMode);
  const [orgName, setOrgName] = useState('');
  const [planId, setPlanId] = useState<PlanTierId>('growth');

  const [inviteToken, setInviteToken] = useState(initialInviteToken || '');
  const [invitePreview, setInvitePreview] = useState<InvitePreview | null>(null);
  const [joinName, setJoinName] = useState('');
  const [joinEmail, setJoinEmail] = useState(signedInEmail || '');
  const [joinPassword, setJoinPassword] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setError('');
    if (initialInviteToken) {
      setInviteToken(initialInviteToken);
    }
    if (signedInEmail && !joinEmail) {
      setJoinEmail(signedInEmail);
    }
  }, [open, initialMode, initialInviteToken, signedInEmail, joinEmail]);

  useEffect(() => {
    const token = inviteToken.trim();
    if (!open || mode !== 'accept_invite' || !token) {
      setInvitePreview(null);
      return;
    }
    let cancelled = false;
    setLoadingPreview(true);
    setError('');
    fetch(`/api/invitations/${encodeURIComponent(token)}`)
      .then(async (res) => {
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || 'Invitation link not found.');
        }
        return (await res.json()) as InvitePreview;
      })
      .then((preview) => {
        if (!cancelled) setInvitePreview(preview);
      })
      .catch((err) => {
        if (!cancelled) {
          setInvitePreview(null);
          setError(err instanceof Error ? err.message : 'Unable to look up invitation.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, mode, inviteToken]);

  if (!open) return null;

  async function handleSignupSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onSignupOrg({orgName: orgName.trim(), planId});
      setOrgName('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create organization workspace.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAcceptSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (joinPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onAcceptInvite({
        token: inviteToken.trim(),
        name: joinName.trim(),
        email: joinEmail.trim(),
        password: joinPassword,
      });
      setJoinName('');
      setJoinPassword('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept invitation.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="org-modal-title"
    >
      <div className="surface-elevated rounded-xl w-full max-w-lg shadow-2xl overflow-hidden page-enter bg-white">
        <div className="ops-panel-header">
          <div>
            <div className="ops-eyebrow mb-0.5">Workspace · Tenant Provisioning</div>
            <h2 id="org-modal-title" className="font-display text-sm font-bold text-[#0B1120]">
              {mode === 'signup' ? 'Create New Organization Workspace' : 'Join Workspace via Invite Link'}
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

        <div className="px-5 pt-4">
          <div className="ops-segmented w-full">
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError('');
              }}
              className={`ops-segmented-btn flex-1 inline-flex items-center justify-center gap-1.5 ${
                mode === 'signup' ? 'ops-segmented-btn-active' : ''
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              New Organization
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('accept_invite');
                setError('');
              }}
              className={`ops-segmented-btn flex-1 inline-flex items-center justify-center gap-1.5 ${
                mode === 'accept_invite' ? 'ops-segmented-btn-active' : ''
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
              Accept Invite Link
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-3 px-3 py-2 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md">
            {error}
          </div>
        )}

        {mode === 'signup' ? (
          <form onSubmit={handleSignupSubmit} className="p-5 space-y-3.5">
            <p className="text-xs text-slate-600 leading-relaxed">
              Provision a separate isolated organization workspace under your account (
              <strong className="text-[#0B1120]">{signedInEmail}</strong>). Seeded teams, categories,
              catalog items, and SLA policies stay strictly scoped to the new workspace.
            </p>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Organization Name
              </label>
              <input
                type="text"
                required
                value={orgName}
                onChange={(e) => setOrgName(e.target.value)}
                placeholder="e.g., Meridian Healthcare IT"
                className="ops-input"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Subscription Allowance Tier
              </label>
              <select
                value={planId}
                onChange={(e) => setPlanId(e.target.value as PlanTierId)}
                className="ops-select"
              >
                <option value="starter">Starter — Up to 3 active agents, 150 tickets/mo</option>
                <option value="growth">Growth — Up to 15 active agents, 2,000 tickets/mo</option>
                <option value="enterprise">Enterprise — Up to 100 active agents, 25,000 tickets/mo</option>
              </select>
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
                {submitting ? 'Provisioning...' : 'Create Organization Workspace'}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleAcceptSubmit} className="p-5 space-y-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Invitation Token
              </label>
              <input
                type="text"
                required
                value={inviteToken}
                onChange={(e) => setInviteToken(e.target.value)}
                placeholder="Paste inv_... token from invitation URL"
                className="ops-input font-mono"
              />
            </div>

            {loadingPreview && (
              <div className="text-xs text-slate-500">Verifying invitation token...</div>
            )}

            {invitePreview && (
              <div className="p-3 bg-slate-50/90 border border-slate-200 rounded-lg text-xs space-y-1">
                <div className="font-semibold text-[#0B1120]">
                  Invited to {invitePreview.orgName}
                </div>
                <div className="text-slate-600">
                  Role: <strong className="capitalize text-[#0B1120]">{invitePreview.roleId}</strong> · Team:{' '}
                  <strong className="text-[#0B1120]">{invitePreview.team}</strong> · Invited by {invitePreview.invitedBy}
                </div>
                {invitePreview.accepted && (
                  <div className="text-red-700 font-medium">
                    This invitation has already been accepted.
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Your Name</label>
                <input
                  type="text"
                  required
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="Samira Patel"
                  className="ops-input"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Your Email</label>
                <input
                  type="email"
                  required
                  value={joinEmail}
                  onChange={(e) => setJoinEmail(e.target.value)}
                  placeholder="samira@company.internal"
                  className="ops-input"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Account Password (min 8 chars)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={joinPassword}
                onChange={(e) => setJoinPassword(e.target.value)}
                placeholder="Enter account password"
                className="ops-input"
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
                disabled={submitting || !inviteToken.trim() || Boolean(invitePreview?.accepted)}
                className="ops-btn-primary"
              >
                {submitting ? 'Joining...' : 'Join Organization Workspace'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
