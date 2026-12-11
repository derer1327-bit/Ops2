import {
  ArrowLeft,
  Building2,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import {
  sendPasswordResetEmail,
  signInWithPopup,
} from 'firebase/auth';
import {useEffect, useRef, useState} from 'react';
import {PanelSwap} from './MotionPrimitives';
import {auth, googleProvider} from '../lib/firebase';
import type {AuthUser, OAuthProvider, PlanTierId, RoleId, WorkspacePayload} from '../types/opsly';

export type AuthMode = 'login' | 'register' | 'invite' | 'claim_demo' | 'forgot_password';

interface InvitePreview {
  id: string;
  orgId: string;
  orgName: string;
  roleId: RoleId;
  team: string;
  invitedBy: string;
  accepted: boolean;
}

interface OAuthSetupNotice {
  provider: OAuthProvider;
  callbackUrl: string;
}

interface AuthScreenProps {
  initialMode: AuthMode;
  initialPlanId?: PlanTierId;
  initialInviteToken?: string;
  demoWorkspaceClaimed: boolean;
  demoOrgName: string;
  oauthProviders?: {
    github: {configured: boolean};
    google: {configured: boolean};
  };
  onModeChange?: (mode: AuthMode) => void;
  onBackToLanding: () => void;
  onLogin: (payload: {email: string; password: string}) => Promise<void>;
  onRegister: (payload: {
    name: string;
    email: string;
    password: string;
    orgName: string;
    planId: PlanTierId;
  }) => Promise<void>;
  onAcceptInvite: (payload: {
    token: string;
    name: string;
    email: string;
    password: string;
  }) => Promise<void>;
  onClaimDemo: (payload: {name: string; email: string; password: string}) => Promise<void>;
  onOAuthComplete: (payload: {
    provider: OAuthProvider;
    token: string;
    user: AuthUser;
    workspace: WorkspacePayload;
  }) => void;
  onFirebaseAuth?: (payload: {
    idToken: string;
    mode: 'login' | 'register' | 'invite' | 'claim_demo';
    orgName?: string;
    planId?: PlanTierId;
    inviteToken?: string;
  }) => Promise<void>;
}

const INPUT_CLASS = 'ops-input';

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M12 5.04c1.77 0 3.35.61 4.6 1.8l3.43-3.43C17.95 1.48 15.23 0.36 12 0.36 7.31 0.36 3.25 3.05 1.28 6.97l3.99 3.1C6.21 7.21 8.87 5.04 12 5.04z"
      />
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.13 2.74-2.39 3.59l3.87 3c2.26-2.09 3.54-5.17 3.54-8.83z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.24-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29l-3.99-3.1C.46 8.23 0 10.06 0 12s.46 3.77 1.28 5.39l3.99-3.1z"
      />
      <path
        fill="#34A853"
        d="M12 23.64c3.24 0 5.96-1.07 7.95-2.9l-3.87-3c-1.08.73-2.46 1.15-4.08 1.15-3.13 0-5.79-2.11-6.73-4.96l-3.99 3.1C3.25 20.95 7.31 23.64 12 23.64z"
      />
    </svg>
  );
}

function GitHubMark() {
  return (
    <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0 fill-current" aria-hidden="true">
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 0.5C5.65 0.5 0.5 5.65 0.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.55 0-.27-.01-1.17-.02-2.12-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11.03 11.03 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.4-5.26 5.68.42.36.79 1.07.79 2.15 0 1.55-.01 2.8-.01 3.18 0 .31.21.67.8.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35 0.5 12 0.5z"
      />
    </svg>
  );
}

export function AuthScreen({
  initialMode,
  initialPlanId = 'growth',
  initialInviteToken = '',
  demoWorkspaceClaimed,
  demoOrgName,
  oauthProviders,
  onModeChange,
  onBackToLanding,
  onLogin,
  onRegister,
  onAcceptInvite,
  onClaimDemo,
  onOAuthComplete,
  onFirebaseAuth,
}: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [firebaseLoading, setFirebaseLoading] = useState(false);
  const [oauthLoading, setOauthLoading] = useState<OAuthProvider | null>(null);
  const [oauthSetupNotice, setOauthSetupNotice] = useState<OAuthSetupNotice | null>(null);
  const [copiedCallback, setCopiedCallback] = useState(false);
  const [error, setError] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const popupPollRef = useRef<number | null>(null);

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [resetEmail, setResetEmail] = useState('');

  // Register fields
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regOrgName, setRegOrgName] = useState('');
  const [regPlanId, setRegPlanId] = useState<PlanTierId>(initialPlanId);

  // Invite fields
  const [inviteToken, setInviteToken] = useState(initialInviteToken);
  const [invitePreview, setInvitePreview] = useState<InvitePreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [invName, setInvName] = useState('');
  const [invEmail, setInvEmail] = useState('');
  const [invPassword, setInvPassword] = useState('');

  // Claim seeded demo workspace fields
  const [claimName, setClaimName] = useState('');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPassword, setClaimPassword] = useState('');

  useEffect(() => {
    setMode(initialMode);
    setError('');
    setResetNotice('');
    setOauthSetupNotice(null);
  }, [initialMode]);

  useEffect(() => {
    setRegPlanId(initialPlanId);
  }, [initialPlanId]);

  useEffect(() => {
    if (initialInviteToken) {
      setInviteToken(initialInviteToken);
    }
  }, [initialInviteToken]);

  useEffect(() => {
    return () => {
      if (popupPollRef.current !== null) {
        window.clearInterval(popupPollRef.current);
      }
    };
  }, []);

  useEffect(() => {
    async function handleOAuthMessage(event: MessageEvent) {
      const origin = event.origin || '';
      const validOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost') ||
        origin.includes('127.0.0.1');
      if (!validOrigin) return;

      const data = event.data as {
        type?: string;
        provider?: OAuthProvider;
        exchangeCode?: string;
        error?: string;
      } | null;
      if (!data || !data.type) return;

      if (data.type === 'OAUTH_AUTH_ERROR') {
        if (popupPollRef.current !== null) {
          window.clearInterval(popupPollRef.current);
          popupPollRef.current = null;
        }
        setOauthLoading(null);
        setError(data.error || 'Single sign-on was cancelled.');
        return;
      }

      if (data.type === 'OAUTH_AUTH_SUCCESS' && data.exchangeCode) {
        if (popupPollRef.current !== null) {
          window.clearInterval(popupPollRef.current);
          popupPollRef.current = null;
        }
        try {
          const res = await fetch('/api/auth/oauth/exchange', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({exchangeCode: data.exchangeCode}),
          });
          const body = (await res.json().catch(() => ({}))) as {
            provider?: OAuthProvider;
            token?: string;
            user?: AuthUser;
            workspace?: WorkspacePayload;
            error?: string;
          };
          if (!res.ok || !body.token || !body.user || !body.workspace) {
            throw new Error(body.error || 'Failed to finalize OAuth sign-in.');
          }
          onOAuthComplete({
            provider: body.provider || data.provider || 'github',
            token: body.token,
            user: body.user,
            workspace: body.workspace,
          });
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Unable to finish OAuth sign-in.');
        } finally {
          setOauthLoading(null);
        }
      }
    }

    window.addEventListener('message', handleOAuthMessage);
    return () => window.removeEventListener('message', handleOAuthMessage);
  }, [onOAuthComplete]);

  useEffect(() => {
    const token = inviteToken.trim();
    if (mode !== 'invite' || !token) {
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
          setError(err instanceof Error ? err.message : 'Unable to verify invitation.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, inviteToken]);

  function switchAuthMode(nextMode: AuthMode) {
    if (nextMode === 'register' && loginEmail && !regEmail) {
      setRegEmail(loginEmail);
    } else if (nextMode === 'login' && regEmail && !loginEmail) {
      setLoginEmail(regEmail);
    } else if (nextMode === 'forgot_password' && loginEmail && !resetEmail) {
      setResetEmail(loginEmail);
    }
    setMode(nextMode);
    setError('');
    setResetNotice('');
    setOauthSetupNotice(null);
    onModeChange?.(nextMode);
  }

  async function handleFirebaseGoogleSignIn() {
    if (!onFirebaseAuth) return;
    if (mode === 'invite' && !inviteToken.trim()) {
      setError('Paste your invitation token above before continuing with Google.');
      return;
    }
    setError('');
    setOauthSetupNotice(null);
    setFirebaseLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const idToken = await cred.user.getIdToken();
      await onFirebaseAuth({
        idToken,
        mode: mode === 'forgot_password' ? 'login' : mode,
        orgName: mode === 'register' ? regOrgName.trim() : undefined,
        planId: mode === 'register' ? regPlanId : 'growth',
        inviteToken: mode === 'invite' ? inviteToken.trim() : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Firebase Google sign-in failed.');
    } finally {
      setFirebaseLoading(false);
    }
  }

  async function handleSubmitForgotPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!resetEmail.trim()) {
      setError('Enter your work email address to receive a password reset link.');
      return;
    }
    setError('');
    setResetNotice('');
    setSubmitting(true);
    try {
      await sendPasswordResetEmail(auth, resetEmail.trim());
      setResetNotice(
        `Password reset instructions sent to ${resetEmail.trim()} if an account exists in Firebase Authentication.`,
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to send password reset email. Check your address and try again.',
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleStartOAuth(provider: OAuthProvider) {
    if (mode === 'invite' && !inviteToken.trim()) {
      setError('Paste your invitation token above before continuing with GitHub or Google.');
      return;
    }
    if (mode === 'invite' && invitePreview?.accepted) {
      setError('This invitation link has already been accepted.');
      return;
    }

    setError('');
    setOauthSetupNotice(null);
    setCopiedCallback(false);
    setOauthLoading(provider);

    try {
      const res = await fetch(`/api/auth/oauth/${provider}/url`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          mode,
          orgName: mode === 'register' ? regOrgName.trim() : undefined,
          planId: mode === 'register' ? regPlanId : 'growth',
          inviteToken: mode === 'invite' ? inviteToken.trim() : undefined,
          origin: window.location.origin,
        }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
        missingCredentials?: boolean;
        callbackUrl?: string;
      };

      if (!res.ok || !body.url) {
        if (body.missingCredentials && body.callbackUrl) {
          setOauthSetupNotice({provider, callbackUrl: body.callbackUrl});
        }
        setError(body.error || `Unable to start ${provider === 'github' ? 'GitHub' : 'Google'} sign-in.`);
        setOauthLoading(null);
        return;
      }

      const width = 560;
      const height = 680;
      const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
      const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));

      const popup = window.open(
        body.url,
        `opslydesk_${provider}_oauth`,
        `width=${width},height=${height},left=${left},top=${top},menubar=no,toolbar=no,status=no`,
      );

      if (!popup) {
        setOauthLoading(null);
        setError('Your browser blocked the sign-in popup window. Please allow popups for this site and try again.');
        return;
      }

      if (popupPollRef.current !== null) {
        window.clearInterval(popupPollRef.current);
      }
      popupPollRef.current = window.setInterval(() => {
        if (popup.closed) {
          if (popupPollRef.current !== null) {
            window.clearInterval(popupPollRef.current);
            popupPollRef.current = null;
          }
          setOauthLoading(null);
        }
      }, 400);
    } catch (err) {
      setOauthLoading(null);
      setError(err instanceof Error ? err.message : 'Unable to reach OAuth sign-in service.');
    }
  }

  async function handleSubmitLogin(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await onLogin({email: loginEmail.trim(), password: loginPassword});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!regOrgName.trim()) {
      setError('Enter an Organization Name above to create your workspace.');
      return;
    }
    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onRegister({
        name: regName.trim(),
        email: regEmail.trim(),
        password: regPassword,
        orgName: regOrgName.trim(),
        planId: regPlanId,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitInvite(e: React.FormEvent) {
    e.preventDefault();
    if (invPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onAcceptInvite({
        token: inviteToken.trim(),
        name: invName.trim(),
        email: invEmail.trim(),
        password: invPassword,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept invitation.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitClaim(e: React.FormEvent) {
    e.preventDefault();
    if (claimPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    setError('');
    setSubmitting(true);
    try {
      await onClaimDemo({
        name: claimName.trim(),
        email: claimEmail.trim(),
        password: claimPassword,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to claim seeded workspace.');
    } finally {
      setSubmitting(false);
    }
  }

  const googleActionLabel =
    mode === 'invite'
      ? 'Join with Google'
      : mode === 'claim_demo'
        ? 'Claim with Google'
        : 'Continue with Google';

  const githubActionLabel =
    mode === 'invite'
      ? 'Join with GitHub'
      : mode === 'claim_demo'
        ? 'Claim with GitHub'
        : 'Continue with GitHub';

  const dividerLabel =
    mode === 'login'
      ? 'or sign in with work email'
      : mode === 'register'
        ? 'or register with work email'
        : mode === 'invite'
          ? 'or complete with password'
          : 'or claim with email & password';

  function renderOAuthButtons() {
    const busy = submitting || oauthLoading !== null || firebaseLoading;
    return (
      <div className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => handleStartOAuth('google')}
            className="w-full py-2.5 px-3.5 text-xs font-semibold text-[#0B1120] bg-white border border-slate-300/95 rounded-lg hover:bg-slate-50 hover:border-slate-400 disabled:opacity-55 inline-flex items-center justify-center gap-2 transition-all shadow-[0_1px_2px_rgba(11,17,32,0.05)] hover:shadow-[0_4px_12px_rgba(11,17,32,0.08)] cursor-pointer"
          >
            {oauthLoading === 'google' ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-700 shrink-0" />
            ) : (
              <GoogleMark />
            )}
            <span>{oauthLoading === 'google' ? 'Connecting Google...' : googleActionLabel}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => handleStartOAuth('github')}
            className="w-full py-2.5 px-3.5 text-xs font-semibold text-white bg-[#0B1120] border border-[#0B1120] rounded-lg hover:bg-slate-800 disabled:opacity-55 inline-flex items-center justify-center gap-2 transition-all shadow-[0_1px_2px_rgba(11,17,32,0.2)] hover:shadow-[0_6px_14px_rgba(11,17,32,0.18)] cursor-pointer"
          >
            {oauthLoading === 'github' ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-400 shrink-0" />
            ) : (
              <GitHubMark />
            )}
            <span>{oauthLoading === 'github' ? 'Connecting GitHub...' : githubActionLabel}</span>
          </button>
        </div>

        {onFirebaseAuth && (
          <button
            type="button"
            disabled={busy}
            onClick={handleFirebaseGoogleSignIn}
            className="w-full py-2.5 px-3.5 text-xs font-medium text-slate-700 bg-slate-50/90 border border-slate-200/90 rounded-lg hover:bg-slate-100 hover:border-slate-300 disabled:opacity-55 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {firebaseLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-700 shrink-0" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-blue-700 shrink-0" />
            )}
            <span>
              {firebaseLoading
                ? 'Authenticating with Firebase...'
                : 'Sign in with Google Workspace (Firebase Auth)'}
            </span>
          </button>
        )}

        {(oauthProviders?.google.configured || oauthProviders?.github.configured) && (
          <div className="text-[11px] text-slate-500 flex items-center justify-center gap-2">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>
              Verified SSO active:{' '}
              {[
                oauthProviders.google.configured ? 'Google' : null,
                oauthProviders.github.configured ? 'GitHub' : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </div>
        )}

        <div className="relative flex items-center py-0.5">
          <div className="flex-grow border-t border-slate-200" />
          <span className="shrink-0 mx-3 text-[11px] font-medium text-slate-400">
            {dividerLabel}
          </span>
          <div className="flex-grow border-t border-slate-200" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F6F7F9] bg-arch-grid flex flex-col">
      <header className="h-16 bg-white/88 backdrop-blur-xl border-b border-slate-200/80 px-6 flex items-center justify-between gap-8 sticky top-0 z-20">
        <button
          type="button"
          onClick={onBackToLanding}
          className="font-display text-lg font-extrabold tracking-tight text-[#0B1120] whitespace-nowrap shrink-0 inline-flex items-center gap-2.5 cursor-pointer"
        >
          <img
            src="/assets/aistudio/opslydesk-logo_4b82d315.png"
            alt="OpslyDesk logo"
            referrerPolicy="no-referrer"
            className="w-7 h-7 object-contain shrink-0"
          />
          <span>OpslyDesk</span>
        </button>

        <button
          type="button"
          onClick={onBackToLanding}
          className="text-xs font-medium text-slate-600 hover:text-[#0B1120] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to overview
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12 page-enter">
        <div className="w-full max-w-[960px] grid grid-cols-1 lg:grid-cols-12 bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[0_28px_64px_-22px_rgba(11,17,32,0.16)]">
          {/* Left Context Panel */}
          <div className="lg:col-span-5 surface-obsidian bg-arch-grid-dark text-white p-8 sm:p-9 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <img
                  src="/assets/aistudio/opslydesk-logo_4b82d315.png"
                  alt="OpslyDesk emblem"
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 object-contain shrink-0"
                />
                <div className="text-[11px] font-mono uppercase tracking-[0.14em] text-blue-400">
                  Workspace Access
                </div>
              </div>
              <h1 className="font-display text-2xl font-bold tracking-tight leading-snug text-white">
                {mode === 'login' && 'Sign in to your organization workspace.'}
                {mode === 'register' && 'Create a dedicated OpslyDesk workspace.'}
                {mode === 'invite' && 'Join your team via invitation link.'}
                {mode === 'claim_demo' && `Claim Admin access for ${demoOrgName}.`}
                {mode === 'forgot_password' && 'Reset your workspace account password.'}
              </h1>
              <p className="text-xs text-slate-300 leading-relaxed">
                {mode === 'login' &&
                  'Authenticate with Google, GitHub, Firebase Auth, or work email credentials to access tickets, SLA engines, CMDB dependencies, and IT Support AI.'}
                {mode === 'register' &&
                  'Each signup provisions a fresh isolated workspace with seeded teams, categories, service catalog items, and multi-timezone SLA calendars.'}
                {mode === 'invite' &&
                  'Verify your single-use organization invite token and complete onboarding with Google, GitHub, or a new password.'}
                {mode === 'claim_demo' &&
                  'First-run setup: claim primary Admin ownership using Google, GitHub, or email credentials to unlock the pre-seeded IT workspace.'}
                {mode === 'forgot_password' &&
                  'Enter your registered email address and Firebase Authentication will send a secure password recovery link.'}
              </p>
            </div>

            <div className="space-y-3 pt-5 border-t border-white/10 text-xs text-slate-300">
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-md bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-400" />
                </span>
                <span>GitHub &amp; Google verified-email OAuth 2.0</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-md bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                  <Lock className="w-3.5 h-3.5 text-blue-400" />
                </span>
                <span>Firebase Auth &amp; salted scrypt verification</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-md bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                  <Building2 className="w-3.5 h-3.5 text-blue-400" />
                </span>
                <span>Isolated per-organization records &amp; 11 RBAC roles</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-7 h-7 rounded-md bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                  <KeyRound className="w-3.5 h-3.5 text-blue-400" />
                </span>
                <span>Server-enforced session &amp; audit logging</span>
              </div>
            </div>
          </div>

          {/* Right Form Panel */}
          <div className="lg:col-span-7 p-6 sm:p-10 space-y-5 bg-white">
            <div
              role="tablist"
              aria-label="Authentication mode"
              className="grid grid-cols-2 sm:flex sm:items-stretch gap-1 p-1 bg-slate-100/95 border border-slate-200/85 rounded-lg"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => switchAuthMode('login')}
                className={`sm:flex-1 px-2.5 py-2 text-xs rounded-md inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                  mode === 'login'
                    ? 'bg-white text-[#0B1120] border border-slate-200/80 shadow-[0_1px_3px_rgba(11,17,32,0.08)] font-semibold'
                    : 'border border-transparent text-slate-600 font-medium hover:text-[#0B1120] hover:bg-white/60'
                }`}
              >
                <LogIn className={`w-3.5 h-3.5 shrink-0 ${mode === 'login' ? 'text-blue-700' : 'text-slate-400'}`} />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => switchAuthMode('register')}
                className={`sm:flex-1 px-2.5 py-2 text-xs rounded-md inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                  mode === 'register'
                    ? 'bg-white text-[#0B1120] border border-slate-200/80 shadow-[0_1px_3px_rgba(11,17,32,0.08)] font-semibold'
                    : 'border border-transparent text-slate-600 font-medium hover:text-[#0B1120] hover:bg-white/60'
                }`}
              >
                <UserPlus className={`w-3.5 h-3.5 shrink-0 ${mode === 'register' ? 'text-blue-700' : 'text-slate-400'}`} />
                <span>New Workspace</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'invite'}
                onClick={() => switchAuthMode('invite')}
                className={`sm:flex-1 px-2.5 py-2 text-xs rounded-md inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                  mode === 'invite'
                    ? 'bg-white text-[#0B1120] border border-slate-200/80 shadow-[0_1px_3px_rgba(11,17,32,0.08)] font-semibold'
                    : 'border border-transparent text-slate-600 font-medium hover:text-[#0B1120] hover:bg-white/60'
                }`}
              >
                <Link2 className={`w-3.5 h-3.5 shrink-0 ${mode === 'invite' ? 'text-blue-700' : 'text-slate-400'}`} />
                <span>Accept Invite</span>
              </button>
              {!demoWorkspaceClaimed && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'claim_demo'}
                  onClick={() => switchAuthMode('claim_demo')}
                  className={`sm:flex-1 px-2.5 py-2 text-xs rounded-md inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer transition-all ${
                    mode === 'claim_demo'
                      ? 'bg-white text-[#0B1120] border border-slate-200/80 shadow-[0_1px_3px_rgba(11,17,32,0.08)] font-semibold'
                      : 'border border-transparent text-slate-600 font-medium hover:text-[#0B1120] hover:bg-white/60'
                  }`}
                >
                  <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${mode === 'claim_demo' ? 'text-blue-700' : 'text-slate-400'}`} />
                  <span>Claim Org</span>
                </button>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="px-3.5 py-2.5 text-xs text-red-700 bg-red-50 border border-red-200 rounded-md space-y-2"
              >
                <div>{error}</div>
                {oauthSetupNotice && (
                  <div className="pt-2 border-t border-red-200/80 space-y-1.5 text-[11px] text-slate-700">
                    <div className="font-semibold text-[#0B1120]">
                      Registered Callback URL for{' '}
                      {oauthSetupNotice.provider === 'github' ? 'GitHub' : 'Google'}:
                    </div>
                    <div className="flex items-center gap-2">
                      <code className="flex-1 px-2 py-1 bg-white border border-red-200 rounded font-mono text-[11px] text-[#0B1120] overflow-x-auto">
                        {oauthSetupNotice.callbackUrl}
                      </code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(oauthSetupNotice.callbackUrl);
                          setCopiedCallback(true);
                          setTimeout(() => setCopiedCallback(false), 2000);
                        }}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded text-[11px] font-medium text-[#0B1120] hover:bg-slate-50 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                      >
                        {copiedCallback ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-700" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            <PanelSwap panelKey={mode}>
            {mode === 'login' && (
              <div className="space-y-4">
                {renderOAuthButtons()}

                <form onSubmit={handleSubmitLogin} className="space-y-4">
                  <div>
                    <label
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                      htmlFor="login-email"
                    >
                      Work Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="you@organization.com"
                        className={`${INPUT_CLASS} pl-9`}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        className="block text-xs font-semibold text-slate-700"
                        htmlFor="login-password"
                      >
                        Password
                      </label>
                      <button
                        type="button"
                        onClick={() => switchAuthMode('forgot_password')}
                        className="text-xs font-medium text-blue-700 hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className={`${INPUT_CLASS} pl-9 pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || oauthLoading !== null || firebaseLoading}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer transition-colors shadow-xs"
                  >
                    {submitting ? 'Signing in...' : 'Sign In with Email'}
                  </button>

                  <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between gap-2">
                    <span>Need a workspace for your organization?</span>
                    <button
                      type="button"
                      onClick={() => switchAuthMode('register')}
                      className="text-blue-700 font-semibold hover:underline cursor-pointer"
                    >
                      Create workspace
                    </button>
                  </div>
                </form>
              </div>
            )}

            {mode === 'forgot_password' && (
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-base font-bold text-[#0B1120]">
                    Recover Account Password
                  </h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Enter your registered work email to receive a password reset link via Firebase Authentication.
                  </p>
                </div>

                {resetNotice && (
                  <div
                    role="status"
                    className="px-3.5 py-2.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md"
                  >
                    {resetNotice}
                  </div>
                )}

                <form onSubmit={handleSubmitForgotPassword} className="space-y-4">
                  <div>
                    <label
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                      htmlFor="reset-email"
                    >
                      Work Email
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="reset-email"
                        type="email"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="you@organization.com"
                        className={`${INPUT_CLASS} pl-9`}
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer transition-colors"
                  >
                    {submitting ? 'Sending reset link...' : 'Send Password Reset Email'}
                  </button>

                  <button
                    type="button"
                    onClick={() => switchAuthMode('login')}
                    className="w-full py-2 px-4 text-xs font-medium text-slate-700 bg-slate-100 rounded-md hover:bg-slate-200 cursor-pointer"
                  >
                    Back to Sign In
                  </button>
                </form>
              </div>
            )}

            {mode === 'register' && (
              <div className="space-y-4">
                <div>
                  <label
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                    htmlFor="reg-org"
                  >
                    Organization Name
                  </label>
                  <input
                    id="reg-org"
                    type="text"
                    value={regOrgName}
                    onChange={(e) => setRegOrgName(e.target.value)}
                    placeholder="e.g., Meridian Systems IT (optional for GitHub/Google SSO)"
                    className={INPUT_CLASS}
                  />
                </div>

                {renderOAuthButtons()}

                <form onSubmit={handleSubmitRegister} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                        htmlFor="reg-name"
                      >
                        Full Name
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        required
                        autoComplete="name"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder="Alex Rivera"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                        htmlFor="reg-email"
                      >
                        Work Email
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        required
                        autoComplete="email"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        placeholder="alex@meridian.org"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label
                          className="block text-xs font-semibold text-slate-700"
                          htmlFor="reg-password"
                        >
                          Password
                        </label>
                        <span
                          className={`text-[11px] font-mono ${
                            regPassword.length >= 8 ? 'text-emerald-700' : 'text-slate-400'
                          }`}
                        >
                          {regPassword.length}/8+ chars
                        </span>
                      </div>
                      <div className="relative">
                        <input
                          id="reg-password"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Create a strong password"
                          className={`${INPUT_CLASS} pr-10`}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((p) => !p)}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" />
                          ) : (
                            <Eye className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                        htmlFor="reg-plan"
                      >
                        Plan Allowance
                      </label>
                      <select
                        id="reg-plan"
                        value={regPlanId}
                        onChange={(e) => setRegPlanId(e.target.value as PlanTierId)}
                        className={INPUT_CLASS}
                      >
                        <option value="starter">Starter (3 agents · 150/mo)</option>
                        <option value="growth">Growth (15 agents · 2,000/mo)</option>
                        <option value="enterprise">Enterprise (100 agents · 25,000/mo)</option>
                      </select>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || oauthLoading !== null}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer transition-colors shadow-xs"
                  >
                    {submitting ? 'Creating workspace...' : 'Create Account & Workspace'}
                  </button>
                </form>
              </div>
            )}

            {mode === 'invite' && (
              <div className="space-y-4">
                <div>
                  <label
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                    htmlFor="inv-token"
                  >
                    Invitation Token
                  </label>
                  <input
                    id="inv-token"
                    type="text"
                    required
                    value={inviteToken}
                    onChange={(e) => setInviteToken(e.target.value)}
                    placeholder="Paste inv_... token"
                    className={`${INPUT_CLASS} font-mono text-xs`}
                  />
                </div>

                {loadingPreview && (
                  <div className="text-xs text-slate-500">Checking invitation link...</div>
                )}

                {invitePreview && (
                  <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-1">
                    <div className="font-semibold text-[#0B1120]">
                      Workspace: {invitePreview.orgName}
                    </div>
                    <div className="text-slate-600">
                      Role: <strong className="capitalize">{invitePreview.roleId}</strong> · Team:{' '}
                      <strong>{invitePreview.team}</strong> · Invited by {invitePreview.invitedBy}
                    </div>
                    {invitePreview.accepted && (
                      <div className="text-red-700 font-medium">
                        This invitation has already been accepted.
                      </div>
                    )}
                  </div>
                )}

                {renderOAuthButtons()}

                <form onSubmit={handleSubmitInvite} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                        htmlFor="inv-name"
                      >
                        Full Name
                      </label>
                      <input
                        id="inv-name"
                        type="text"
                        required
                        value={invName}
                        onChange={(e) => setInvName(e.target.value)}
                        placeholder="Samira Patel"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                        htmlFor="inv-email"
                      >
                        Work Email
                      </label>
                      <input
                        id="inv-email"
                        type="email"
                        required
                        value={invEmail}
                        onChange={(e) => setInvEmail(e.target.value)}
                        placeholder="samira@company.internal"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        className="block text-xs font-semibold text-slate-700"
                        htmlFor="inv-password"
                      >
                        Password
                      </label>
                      <span
                        className={`text-[11px] font-mono ${
                          invPassword.length >= 8 ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {invPassword.length}/8+ chars
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        id="inv-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={invPassword}
                        onChange={(e) => setInvPassword(e.target.value)}
                        placeholder="Set your account password"
                        className={`${INPUT_CLASS} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      submitting ||
                      oauthLoading !== null ||
                      !inviteToken.trim() ||
                      Boolean(invitePreview?.accepted)
                    }
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer transition-colors shadow-xs"
                  >
                    {submitting ? 'Joining workspace...' : 'Accept Invite & Sign In'}
                  </button>
                </form>
              </div>
            )}

            {mode === 'claim_demo' && !demoWorkspaceClaimed && (
              <div className="space-y-4">
                <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-600 leading-relaxed">
                  Claim primary Admin ownership of the pre-seeded{' '}
                  <strong className="text-[#0B1120]">{demoOrgName}</strong> workspace with Google,
                  GitHub, or email credentials. Once claimed, this setup locks.
                </div>

                {renderOAuthButtons()}

                <form onSubmit={handleSubmitClaim} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                        htmlFor="claim-name"
                      >
                        Admin Full Name
                      </label>
                      <input
                        id="claim-name"
                        type="text"
                        required
                        value={claimName}
                        onChange={(e) => setClaimName(e.target.value)}
                        placeholder="Elena Rostova"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label
                        className="block text-xs font-semibold text-slate-700 mb-1.5"
                        htmlFor="claim-email"
                      >
                        Admin Email
                      </label>
                      <input
                        id="claim-email"
                        type="email"
                        required
                        value={claimEmail}
                        onChange={(e) => setClaimEmail(e.target.value)}
                        placeholder="elena@northstar.internal"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        className="block text-xs font-semibold text-slate-700"
                        htmlFor="claim-password"
                      >
                        Admin Password
                      </label>
                      <span
                        className={`text-[11px] font-mono ${
                          claimPassword.length >= 8 ? 'text-emerald-700' : 'text-slate-400'
                        }`}
                      >
                        {claimPassword.length}/8+ chars
                      </span>
                    </div>
                    <div className="relative">
                      <input
                        id="claim-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={claimPassword}
                        onChange={(e) => setClaimPassword(e.target.value)}
                        placeholder="Choose your Admin password"
                        className={`${INPUT_CLASS} pr-10`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((p) => !p)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={submitting || oauthLoading !== null}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-700 rounded-md hover:bg-blue-800 disabled:opacity-50 cursor-pointer transition-colors shadow-xs"
                  >
                    {submitting ? 'Claiming Admin account...' : `Claim ${demoOrgName} & Enter`}
                  </button>
                </form>
              </div>
            )}
            </PanelSwap>
          </div>
        </div>
      </main>
    </div>
  );
}
