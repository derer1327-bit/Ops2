import {
  AlertOctagon,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Building2,
  CheckCheck,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Database,
  GitPullRequest,
  Globe,
  Home,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageCircle,
  Network,
  PackageCheck,
  Plus,
  Search,
  Settings,
  ShieldCheck,
  Ticket as TicketIcon,
  User as UserIcon,
  Users,
  Workflow,
  X,
} from 'lucide-react';
import {AnimatePresence, motion, MotionConfig} from 'motion/react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {AgentAvatar} from './components/AgentAvatar';
import {AppPreloader, RouteProgressBar} from './components/AppPreloader';
import {CommandPalette} from './components/CommandPalette';
import {OPSLY_EASE} from './components/MotionPrimitives';
import {NewTicketModal} from './components/NewTicketModal';
import {OfflineIndicator} from './components/OfflineIndicator';
import {OrgSignupModal} from './components/OrgSignupModal';
import {PWAInstallButton} from './components/PWAInstallButton';
import {useI18n} from './i18n/I18nContext';
import {AppPageRouter} from './pages/app/AppPageRouter';
import {AuthPage, type AuthMode} from './pages/auth/AuthPage';
import {PublicPageRouter} from './pages/public/PublicPageRouter';
import {auth, testConnection} from './lib/firebase';
import {
  mirrorAssetToFirestore,
  mirrorRequestToFirestore,
  mirrorTicketToFirestore,
  syncFirebaseUserAndWorkspace,
  uploadAttachmentToFirebaseStorage,
} from './lib/firestoreService';
import {normalizeEnterpriseRole} from './lib/rbac';
import {buildPath, parseRoute, type AppRoute, type PublicPageSlug} from './lib/router';
import type {
  AssetItem,
  AuthStatusPayload,
  AuthUser,
  BillingInterval,
  CatalogItem,
  CatalogRequest,
  ChangeRecord,
  ChatMessage,
  ChatThread,
  CmdbRelation,
  DepartmentRecord,
  KnowledgeArticle,
  LocationRecord,
  OAuthProvider,
  OrganizationInvitation,
  PageKey,
  PermissionAction,
  PermissionMatrix,
  PlanTierId,
  ProblemRecord,
  RoleId,
  SlaPolicy,
  SubscriptionPlan,
  SupportGroupRecord,
  Ticket,
  TicketImpact,
  TicketKind,
  TicketPriority,
  TicketStatus,
  TicketUrgency,
  UserInquiry,
  VendorRecord,
  WorkspacePayload,
} from './types/opsly';

export default function App() {
  const initialParsedRoute = parseRoute(window.location.pathname, window.location.search);
  const [viewMode, setViewMode] = useState<'landing' | 'auth' | 'app'>(
    initialParsedRoute.area === 'auth' || initialParsedRoute.area === 'app' ? 'auth' : 'landing',
  );
  const [publicPage, setPublicPage] = useState<PublicPageSlug>(
    initialParsedRoute.area === 'public' ? initialParsedRoute.page : 'home',
  );
  const [authMode, setAuthMode] = useState<AuthMode>(
    initialParsedRoute.area === 'auth' ? initialParsedRoute.mode : 'login',
  );
  const [authPlanId, setAuthPlanId] = useState<PlanTierId>(
    initialParsedRoute.area === 'auth' && initialParsedRoute.planId
      ? initialParsedRoute.planId
      : 'growth',
  );
  const [authToken, setAuthToken] = useState<string | null>(null);
  const authTokenRef = useRef<string | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [publicPlans, setPublicPlans] = useState<SubscriptionPlan[]>([]);
  const [demoWorkspaceClaimed, setDemoWorkspaceClaimed] = useState(false);
  const [demoOrgName, setDemoOrgName] = useState('Northstar Internal IT');
  const [oauthProviders, setOauthProviders] = useState<{
    github: {configured: boolean};
    google: {configured: boolean};
  }>({
    github: {configured: false},
    google: {configured: false},
  });

  const [workspace, setWorkspace] = useState<WorkspacePayload | null>(null);
  const [activeOrgId, setActiveOrgId] = useState<string>('org-northstar');
  const activeOrgIdRef = useRef<string>('org-northstar');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<PageKey>(
    initialParsedRoute.area === 'app' ? initialParsedRoute.page : 'overview',
  );
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(
    initialParsedRoute.area === 'app' ? (initialParsedRoute.ticketId ?? null) : null,
  );
  const intendedAppRouteRef = useRef<{page: PageKey; ticketId?: string | null} | null>(
    initialParsedRoute.area === 'app'
      ? {page: initialParsedRoute.page, ticketId: initialParsedRoute.ticketId ?? null}
      : null,
  );
  const [newTicketOpen, setNewTicketOpen] = useState(false);
  const [orgModalOpen, setOrgModalOpen] = useState(false);
  const [orgModalMode, setOrgModalMode] = useState<'signup' | 'accept_invite'>('signup');
  const [pendingInviteToken, setPendingInviteToken] = useState<string>(
    initialParsedRoute.area === 'auth' && initialParsedRoute.inviteToken
      ? initialParsedRoute.inviteToken
      : '',
  );
  const {lang, toggleLang, t} = useI18n();
  const [commandOpen, setCommandOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [initialBooting, setInitialBooting] = useState(true);
  const [routeTransitioning, setRouteTransitioning] = useState(false);
  const routeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const mainScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeOrgIdRef.current = activeOrgId;
  }, [activeOrgId]);

  useEffect(() => {
    authTokenRef.current = authToken;
  }, [authToken]);

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTo({top: 0});
    }
  }, [activeTab, selectedTicketId]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const applyRouteState = useCallback((route: AppRoute) => {
    if (route.area === 'public') {
      setPublicPage(route.page);
      setViewMode('landing');
      window.scrollTo({top: 0});
      return;
    }
    if (route.area === 'auth') {
      setAuthMode(route.mode);
      if (route.planId) setAuthPlanId(route.planId);
      if (route.inviteToken) setPendingInviteToken(route.inviteToken);
      setViewMode('auth');
      window.scrollTo({top: 0});
      return;
    }
    if (!authTokenRef.current) {
      intendedAppRouteRef.current = {page: route.page, ticketId: route.ticketId ?? null};
      setAuthMode('login');
      setViewMode('auth');
      return;
    }
    setActiveTab(route.page);
    setSelectedTicketId(route.ticketId ?? null);
    setViewMode('app');
  }, []);

  const triggerRouteProgress = useCallback(() => {
    setRouteTransitioning(true);
    if (routeTimerRef.current) clearTimeout(routeTimerRef.current);
    routeTimerRef.current = setTimeout(() => {
      setRouteTransitioning(false);
    }, 220);
  }, []);

  const navigate = useCallback(
    (route: AppRoute, replace = false) => {
      triggerRouteProgress();
      let effectiveRoute: AppRoute = route;
      if (route.area === 'app' && !authTokenRef.current) {
        intendedAppRouteRef.current = {page: route.page, ticketId: route.ticketId ?? null};
        effectiveRoute = {area: 'auth', mode: 'login'};
      }
      applyRouteState(effectiveRoute);
      const nextPath = buildPath(effectiveRoute);
      if (`${window.location.pathname}${window.location.search}` !== nextPath) {
        if (replace) {
          window.history.replaceState({}, '', nextPath);
        } else {
          window.history.pushState({}, '', nextPath);
        }
      }
    },
    [applyRouteState, triggerRouteProgress],
  );

  const clearSessionState = useCallback(() => {
    authTokenRef.current = null;
    setAuthToken(null);
    setAuthUser(null);
    setWorkspace(null);
    setSelectedTicketId(null);
    setCommandOpen(false);
    setNewTicketOpen(false);
    setOrgModalOpen(false);
    setMobileMenuOpen(false);
  }, []);

  const refreshPublicBootstrap = useCallback(async () => {
    try {
      const [statusRes, plansRes] = await Promise.all([
        fetch('/api/auth/status'),
        fetch('/api/public/plans'),
      ]);
      if (statusRes.ok) {
        const statusData = (await statusRes.json()) as AuthStatusPayload;
        setDemoWorkspaceClaimed(statusData.demoWorkspaceClaimed);
        setDemoOrgName(statusData.demoOrgName);
        if (statusData.oauthProviders) {
          setOauthProviders(statusData.oauthProviders);
        }
      }
      if (plansRes.ok) {
        const plansData = (await plansRes.json()) as {plans: SubscriptionPlan[]};
        setPublicPlans(plansData.plans);
      }
    } catch {
      // ignore transient network check errors on landing
    }
  }, []);

  const loadWorkspace = useCallback(
    async (silent = false, overrideOrgId?: string) => {
      const token = authTokenRef.current;
      if (!token) return;
      const targetOrg = overrideOrgId || activeOrgIdRef.current;
      if (!silent) setLoading(true);
      setError(null);
      try {
        const res = await fetch('/api/workspace', {
          headers: {
            Authorization: `Bearer ${token}`,
            'x-opsly-org': targetOrg,
          },
        });
        if (res.status === 401) {
          clearSessionState();
          navigate({area: 'auth', mode: 'login'}, true);
          showToast('Your session expired. Please sign in again.');
          return;
        }
        if (!res.ok) {
          const body = await res.json().catch(() => ({}));
          throw new Error(body.error || `Failed to load workspace (${res.status})`);
        }
        const data = (await res.json()) as WorkspacePayload;
        setWorkspace(data);
        setActiveOrgId(data.organization.id);
        activeOrgIdRef.current = data.organization.id;
      } catch (err) {
        if (!silent) {
          setError(err instanceof Error ? err.message : 'Unable to reach OpslyDesk server.');
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [clearSessionState, navigate, showToast],
  );

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const orgParam = params.get('org');
    if (orgParam) {
      activeOrgIdRef.current = orgParam;
      setActiveOrgId(orgParam);
    }
    let bootDismissed = false;
    const minBootHold = new Promise((resolve) => setTimeout(resolve, 420));
    Promise.all([refreshPublicBootstrap(), minBootHold]).finally(() => {
      if (!bootDismissed) setInitialBooting(false);
    });
    testConnection().catch(() => {});

    if (initialParsedRoute.area === 'app' && !authTokenRef.current) {
      window.history.replaceState({}, '', '/auth/login');
    }

    function handlePopState() {
      const parsed = parseRoute(window.location.pathname, window.location.search);
      applyRouteState(parsed);
    }
    window.addEventListener('popstate', handlePopState);
    return () => {
      bootDismissed = true;
      if (routeTimerRef.current) clearTimeout(routeTimerRef.current);
      window.removeEventListener('popstate', handlePopState);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [applyRouteState, refreshPublicBootstrap]);

  // Global Cmd/Ctrl + K shortcut for Command Palette inside workspace
  useEffect(() => {
    if (viewMode !== 'app') return;
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewMode]);

  // Authenticated real-time WebSocket stream on /ws (scoped to active org & user token)
  useEffect(() => {
    if (!authToken) {
      setWsConnected(false);
      wsRef.current?.close();
      wsRef.current = null;
      return;
    }

    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    function connect() {
      if (closed || !authTokenRef.current) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(
        `${proto}//${window.location.host}/ws?token=${encodeURIComponent(authTokenRef.current)}`,
      );
      wsRef.current = ws;

      ws.onopen = () => {
        setWsConnected(true);
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as {
            type: string;
            orgId?: string;
            threadId?: string;
            message?: ChatMessage;
            thread?: ChatThread;
          };

          if (payload.orgId && payload.orgId !== activeOrgIdRef.current) {
            return;
          }

          if (payload.type === 'chat:message' && payload.threadId && payload.message) {
            const incomingMsg = payload.message;
            setWorkspace((prev) => {
              if (!prev) return prev;
              return {
                ...prev,
                chatThreads: prev.chatThreads.map((t) => {
                  if (t.id !== payload.threadId) return t;
                  if (t.messages.some((m) => m.id === incomingMsg.id)) return t;
                  return {
                    ...t,
                    updatedAt: incomingMsg.createdAt,
                    messages: [...t.messages, incomingMsg],
                  };
                }),
              };
            });
          } else if (payload.type === 'chat:thread_created' && payload.thread) {
            const newThread = payload.thread;
            setWorkspace((prev) => {
              if (!prev) return prev;
              if (prev.chatThreads.some((t) => t.id === newThread.id)) return prev;
              return {...prev, chatThreads: [newThread, ...prev.chatThreads]};
            });
          } else if (payload.type === 'workspace:updated') {
            loadWorkspace(true);
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = (ev) => {
        setWsConnected(false);
        if (!closed && ev.code !== 4401 && authTokenRef.current) {
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    }

    connect();
    return () => {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [authToken, loadWorkspace]);

  const activeAgent = useMemo(() => {
    if (!workspace) return null;
    if (authUser) {
      const matched = workspace.agents.find(
        (a) => a.email.toLowerCase() === authUser.email.toLowerCase(),
      );
      if (matched) return matched;
    }
    return workspace.agents[0] || null;
  }, [workspace, authUser]);

  const activeRoleId: RoleId = useMemo(() => {
    if (authUser && workspace) {
      const membership = authUser.memberships.find(
        (m) => m.orgId === workspace.organization.id,
      );
      if (membership) return membership.roleId;
    }
    return activeAgent?.roleId || 'viewer';
  }, [authUser, workspace, activeAgent]);

  const canPerm = useCallback(
    (page: PageKey, action: PermissionAction): boolean => {
      if (!workspace) return false;
      return workspace.permissionMatrix?.[activeRoleId]?.[page]?.[action] ?? false;
    },
    [workspace, activeRoleId],
  );

  const apiFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const token = authTokenRef.current;
      if (!token) {
        throw new Error('Authentication required. Please sign in.');
      }
      const headers = new Headers(init.headers);
      if (!headers.has('Content-Type') && init.body) {
        headers.set('Content-Type', 'application/json');
      }
      headers.set('Authorization', `Bearer ${token}`);
      headers.set('x-opsly-org', activeOrgIdRef.current);
      const res = await fetch(url, {...init, headers});
      if (res.status === 401) {
        clearSessionState();
        setAuthMode('login');
        setViewMode('auth');
        showToast('Session expired. Please sign in again.');
        throw new Error('Authentication required.');
      }
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const msg = body.error || `Request failed (${res.status})`;
        showToast(msg);
        throw new Error(msg);
      }
      return res;
    },
    [clearSessionState, showToast],
  );

  const activeTicketsCount = useMemo(
    () =>
      workspace
        ? workspace.tickets.filter((t) => t.status !== 'resolved' && t.status !== 'closed').length
        : 0,
    [workspace],
  );

  const incidentsCount = useMemo(
    () => (workspace ? workspace.tickets.filter((t) => t.kind === 'incident').length : 0),
    [workspace],
  );

  const activeChatsCount = useMemo(
    () => (workspace ? workspace.chatThreads.filter((c) => c.status === 'active').length : 0),
    [workspace],
  );

  const pendingInquiriesCount = useMemo(
    () => (workspace ? workspace.inquiries.filter((i) => i.triageState === 'new').length : 0),
    [workspace],
  );

  const pendingChangesCount = useMemo(
    () =>
      workspace ? workspace.changes.filter((c) => c.status === 'pending_approval').length : 0,
    [workspace],
  );

  function openTicketInWorkspace(ticketId: string) {
    setMobileMenuOpen(false);
    navigate({area: 'app', page: 'tickets', ticketId});
  }

  function enterAuthenticatedSession(data: {
    token: string;
    user: AuthUser;
    workspace: WorkspacePayload;
  }, defaultTab: PageKey = 'overview') {
    authTokenRef.current = data.token;
    setAuthToken(data.token);
    setAuthUser(data.user);
    activeOrgIdRef.current = data.workspace.organization.id;
    setActiveOrgId(data.workspace.organization.id);
    setWorkspace(data.workspace);
    setError(null);

    const membership = data.user.memberships.find((m) => m.orgId === data.workspace.organization.id);
    if (auth.currentUser) {
      syncFirebaseUserAndWorkspace({
        orgId: data.workspace.organization.id,
        orgName: data.workspace.organization.name,
        orgSlug: data.workspace.organization.slug,
        planId: data.workspace.organization.planId,
        roleId: membership?.roleId || 'employee',
        team: membership?.team || 'Operations',
        displayName: data.user.name,
        email: data.user.email,
      }).catch(() => {});
    }

    const effectiveDefault: PageKey =
      membership && normalizeEnterpriseRole(membership.roleId) === 'employee'
        ? 'portal'
        : defaultTab;

    const dest = intendedAppRouteRef.current;
    intendedAppRouteRef.current = null;
    if (dest) {
      navigate({area: 'app', page: dest.page, ticketId: dest.ticketId ?? null}, true);
    } else {
      navigate({area: 'app', page: effectiveDefault, ticketId: null}, true);
    }
  }

  async function handleLogin(payload: {email: string; password: string}) {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Invalid email or password.');
    }
    const data = (await res.json()) as {
      token: string;
      user: AuthUser;
      workspace: WorkspacePayload;
    };
    enterAuthenticatedSession(data, 'overview');
    showToast(`Signed in to ${data.workspace.organization.name}`);
  }

  async function handleRegister(payload: {
    name: string;
    email: string;
    password: string;
    orgName: string;
    planId: PlanTierId;
  }) {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Unable to register workspace.');
    }
    const data = (await res.json()) as {
      token: string;
      user: AuthUser;
      workspace: WorkspacePayload;
    };
    enterAuthenticatedSession(data, 'overview');
    showToast(`Created organization workspace: ${data.workspace.organization.name}`);
  }

  async function handleClaimDemo(payload: {name: string; email: string; password: string}) {
    const res = await fetch('/api/auth/claim-demo', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Unable to claim seeded workspace.');
    }
    const data = (await res.json()) as {
      token: string;
      user: AuthUser;
      workspace: WorkspacePayload;
    };
    setDemoWorkspaceClaimed(true);
    enterAuthenticatedSession(data, 'overview');
    showToast(`Claimed Admin access for ${data.workspace.organization.name}`);
  }

  function handleOAuthComplete(data: {
    provider: OAuthProvider;
    token: string;
    user: AuthUser;
    workspace: WorkspacePayload;
  }) {
    const providerLabel = data.provider === 'github' ? 'GitHub' : 'Google';
    if (authMode === 'claim_demo') {
      setDemoWorkspaceClaimed(true);
    }
    enterAuthenticatedSession(data, 'overview');
    showToast(`Signed in with ${providerLabel} · ${data.workspace.organization.name}`);
  }

  async function handleFirebaseAuth(payload: {
    idToken: string;
    mode: 'login' | 'register' | 'invite' | 'claim_demo';
    orgName?: string;
    planId?: PlanTierId;
    inviteToken?: string;
  }) {
    const res = await fetch('/api/auth/firebase', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Firebase authentication failed.');
    }
    const data = (await res.json()) as {
      token: string;
      user: AuthUser;
      workspace: WorkspacePayload;
    };
    if (payload.mode === 'claim_demo') {
      setDemoWorkspaceClaimed(true);
    }
    enterAuthenticatedSession(data, 'overview');
    showToast(`Signed in with Firebase · ${data.workspace.organization.name}`);
  }

  async function handleLogout() {
    const token = authTokenRef.current;
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: {Authorization: `Bearer ${token}`},
      }).catch(() => {});
    }
    clearSessionState();
    await refreshPublicBootstrap();
    navigate({area: 'public', page: 'home'});
    showToast('Signed out of OpslyDesk');
  }

  async function handleDownloadAttachment(attId: string, fileName: string) {
    const token = authTokenRef.current;
    if (!token) return;
    try {
      const res = await fetch(`/api/attachments/${encodeURIComponent(attId)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'x-opsly-org': activeOrgIdRef.current,
        },
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        throw new Error(body.error || 'Unable to download attachment.');
      }
      const blob = await res.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Download failed');
    }
  }

  async function handleSwitchOrg(nextOrgId: string) {
    const token = authTokenRef.current;
    if (!token || !nextOrgId || nextOrgId === activeOrgIdRef.current) return;
    setSelectedTicketId(null);
    activeOrgIdRef.current = nextOrgId;
    setActiveOrgId(nextOrgId);
    const res = await fetch('/api/workspace', {
      headers: {
        Authorization: `Bearer ${token}`,
        'x-opsly-org': nextOrgId,
      },
    });
    if (res.status === 401) {
      clearSessionState();
      setAuthMode('login');
      setViewMode('auth');
      return;
    }
    if (res.ok) {
      const data = (await res.json()) as WorkspacePayload;
      setWorkspace(data);
      setActiveTab('overview');
      showToast(`Signed into workspace: ${data.organization.name}`);
    } else {
      const body = await res.json().catch(() => ({}));
      showToast(body.error || 'Access denied to selected workspace.');
    }
  }

  async function handleSignupOrg(payload: {orgName: string; planId: PlanTierId}) {
    const res = await apiFetch('/api/organizations/signup', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as {
      orgId: string;
      user?: AuthUser;
      workspace: WorkspacePayload;
    };
    if (data.user) {
      setAuthUser(data.user);
    }
    activeOrgIdRef.current = data.orgId;
    setActiveOrgId(data.orgId);
    setWorkspace(data.workspace);
    setSelectedTicketId(null);
    setActiveTab('overview');
    showToast(`Created isolated workspace: ${data.workspace.organization.name}`);
  }

  async function handleAcceptInvite(payload: {
    token: string;
    name: string;
    email: string;
    password: string;
  }) {
    const res = await fetch(`/api/invitations/${encodeURIComponent(payload.token)}/accept`, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        name: payload.name,
        email: payload.email,
        password: payload.password,
      }),
    });
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || 'Failed to accept invitation.');
    }
    const data = (await res.json()) as {
      token: string;
      orgId: string;
      member: {id: string; name: string; role: string};
      user: AuthUser;
      workspace: WorkspacePayload;
    };
    enterAuthenticatedSession(data, 'tickets');
    showToast(`Joined ${data.workspace.organization.name} as ${data.member.role}`);
  }

  async function handleCreateTeam(name: string) {
    await apiFetch('/api/teams', {
      method: 'POST',
      body: JSON.stringify({name, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast(`Added team "${name}"`);
  }

  async function handleCreateCategory(name: string) {
    await apiFetch('/api/categories', {
      method: 'POST',
      body: JSON.stringify({name, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast(`Added category "${name}"`);
  }

  async function handleCreateInvitation(payload: {
    roleId: RoleId;
    team: string;
    invitedEmail?: string;
  }): Promise<OrganizationInvitation> {
    const res = await apiFetch('/api/invitations', {
      method: 'POST',
      body: JSON.stringify({...payload, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    const inv = (await res.json()) as OrganizationInvitation;
    await loadWorkspace(true);
    showToast(`Created ${inv.roleId} invitation link (${inv.id})`);
    return inv;
  }

  async function handleCreateTicket(payload: {
    subject: string;
    description: string;
    kind: TicketKind;
    category: string;
    team: string;
    queue: string;
    priority: TicketPriority;
    impact?: TicketImpact;
    urgency?: TicketUrgency;
    department: string;
    requesterName: string;
    requesterEmail: string;
    assigneeId: string | null;
    assetId: string | null;
    channel: 'Portal' | 'Email' | 'Slack' | 'API';
  }) {
    const res = await apiFetch('/api/tickets', {
      method: 'POST',
      body: JSON.stringify({...payload, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    const created = (await res.json()) as Ticket;
    if (auth.currentUser) {
      mirrorTicketToFirestore(activeOrgIdRef.current, created).catch(() => {});
    }
    await loadWorkspace(true);
    setSelectedTicketId(created.id);
    setActiveTab('tickets');
    showToast(`Created ${created.ticketNumber || created.id}`);
  }

  async function handleUpdateTicket(id: string, patch: Partial<Ticket>) {
    const res = await apiFetch(`/api/tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({...patch, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    const updated = (await res.json()) as Ticket;
    if (auth.currentUser) {
      mirrorTicketToFirestore(activeOrgIdRef.current, updated).catch(() => {});
    }
    setWorkspace((prev) =>
      prev ? {...prev, tickets: prev.tickets.map((t) => (t.id === id ? updated : t))} : prev,
    );
    showToast(`Updated ${id}`);
  }

  async function handleEscalateTicket(id: string, reason: string, targetTeam?: string) {
    const res = await apiFetch(`/api/tickets/${id}/escalate`, {
      method: 'POST',
      body: JSON.stringify({reason, targetTeam}),
    });
    const updated = (await res.json()) as Ticket;
    setWorkspace((prev) =>
      prev ? {...prev, tickets: prev.tickets.map((t) => (t.id === id ? updated : t))} : prev,
    );
    showToast(`Escalated ${id}`);
  }

  async function handleReopenTicket(id: string, reason: string) {
    const res = await apiFetch(`/api/tickets/${id}/reopen`, {
      method: 'POST',
      body: JSON.stringify({reason}),
    });
    const updated = (await res.json()) as Ticket;
    setWorkspace((prev) =>
      prev ? {...prev, tickets: prev.tickets.map((t) => (t.id === id ? updated : t))} : prev,
    );
    showToast(`Reopened ${id}`);
  }

  async function handleLinkTickets(id: string, relatedTicketId: string, markDuplicate?: boolean) {
    const res = await apiFetch(`/api/tickets/${id}/link`, {
      method: 'POST',
      body: JSON.stringify({relatedTicketId, markDuplicate: Boolean(markDuplicate)}),
    });
    const updated = (await res.json()) as Ticket;
    setWorkspace((prev) =>
      prev ? {...prev, tickets: prev.tickets.map((t) => (t.id === id ? updated : t))} : prev,
    );
    showToast(`Linked ${relatedTicketId} to ${id}`);
  }

  async function handleBulkUpdateTickets(payload: {
    ids: string[];
    status?: TicketStatus;
    priority?: TicketPriority;
    assigneeId?: string | null;
    team?: string;
  }) {
    const res = await apiFetch('/api/tickets/bulk', {
      method: 'POST',
      body: JSON.stringify({...payload, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    const result = (await res.json()) as {updatedCount: number};
    await loadWorkspace(true);
    showToast(`Bulk updated ${result.updatedCount} tickets`);
  }

  async function handleToggleWatcher(
    ticketId: string,
    agentId: string,
    action: 'add' | 'remove',
  ) {
    const res = await apiFetch(`/api/tickets/${ticketId}/watchers`, {
      method: 'POST',
      body: JSON.stringify({
        agentId,
        action,
        actorName: activeAgent?.name,
        actorRole: activeAgent?.role,
      }),
    });
    const updated = (await res.json()) as Ticket;
    setWorkspace((prev) =>
      prev ? {...prev, tickets: prev.tickets.map((t) => (t.id === ticketId ? updated : t))} : prev,
    );
    showToast(`${action === 'add' ? 'Added' : 'Removed'} watcher on ${ticketId}`);
  }

  async function handleUploadAttachment(
    ticketId: string,
    payload: {fileName: string; mimeType: string; base64Data: string; file?: File},
  ) {
    if (payload.file && auth.currentUser) {
      uploadAttachmentToFirebaseStorage(activeOrgIdRef.current, ticketId, payload.file).catch(
        () => {},
      );
    }
    const res = await apiFetch(`/api/tickets/${ticketId}/attachments`, {
      method: 'POST',
      body: JSON.stringify({
        fileName: payload.fileName,
        mimeType: payload.mimeType,
        base64Data: payload.base64Data,
        actorName: activeAgent?.name,
        actorRole: activeAgent?.role,
      }),
    });
    const updated = (await res.json()) as Ticket;
    setWorkspace((prev) =>
      prev ? {...prev, tickets: prev.tickets.map((t) => (t.id === ticketId ? updated : t))} : prev,
    );
    showToast(`Attached ${payload.fileName} to ${ticketId}`);
  }

  async function handleAddComment(id: string, visibility: 'public' | 'internal', body: string) {
    const res = await apiFetch(`/api/tickets/${id}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        authorName: activeAgent?.name,
        authorRole: activeAgent?.role,
        authorAvatar: activeAgent?.avatar,
        visibility,
        body,
      }),
    });
    const updated = (await res.json()) as Ticket;
    setWorkspace((prev) =>
      prev ? {...prev, tickets: prev.tickets.map((t) => (t.id === id ? updated : t))} : prev,
    );
    showToast(visibility === 'internal' ? `Internal note added to ${id}` : `Reply sent on ${id}`);
  }

  async function handleMergeTickets(targetId: string, sourceIds: string[]) {
    await apiFetch('/api/tickets/merge', {
      method: 'POST',
      body: JSON.stringify({
        targetId,
        sourceIds,
        actorName: activeAgent?.name,
        actorRole: activeAgent?.role,
      }),
    });
    await loadWorkspace(true);
    showToast(`Merged ${sourceIds.length} ticket${sourceIds.length > 1 ? 's' : ''} into ${targetId}`);
  }

  async function handleStartChatThread(payload: {
    participantName: string;
    participantEmail: string;
    department: string;
    topic: string;
    initialMessage: string;
  }): Promise<string> {
    const res = await apiFetch('/api/chat/threads', {
      method: 'POST',
      body: JSON.stringify({...payload, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    const thread = (await res.json()) as ChatThread;
    await loadWorkspace(true);
    showToast(`Started live chat ${thread.id}`);
    return thread.id;
  }

  async function handleSendChatMessage(
    threadId: string,
    body: string,
    senderRole: 'agent' | 'employee' = 'agent',
  ) {
    const thread = workspace?.chatThreads.find((t) => t.id === threadId);
    const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const senderName =
      senderRole === 'employee' ? thread?.participantName || 'Employee' : activeAgent?.name || 'Agent';
    const senderAvatar = senderRole === 'agent' ? activeAgent?.avatar : undefined;

    await apiFetch(`/api/chat/threads/${threadId}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        id,
        senderName,
        senderRole,
        senderAvatar,
        body,
        actorRole: activeAgent?.role,
      }),
    });
  }

  async function handleConvertChatToTicket(
    threadId: string,
    opts: {kind: TicketKind; priority: TicketPriority; assigneeId: string | null},
  ) {
    const res = await apiFetch(`/api/chat/threads/${threadId}/convert`, {
      method: 'POST',
      body: JSON.stringify({...opts, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    const data = (await res.json()) as {thread: ChatThread; ticket: Ticket};
    await loadWorkspace(true);
    showToast(`Escalated ${threadId} to ${data.ticket.id}`);
  }

  async function handleResolveChatThread(threadId: string, status: 'active' | 'resolved') {
    await apiFetch(`/api/chat/threads/${threadId}`, {
      method: 'PATCH',
      body: JSON.stringify({status, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast(`Chat ${threadId} marked ${status}`);
  }

  async function handleCreateInquiry(payload: {
    senderName: string;
    senderEmail: string;
    department: string;
    channel: 'Web Portal' | 'Slack Bridge' | 'Email Intake';
    subject: string;
    message: string;
  }) {
    const res = await apiFetch('/api/inquiries', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const created = (await res.json()) as UserInquiry;
    await loadWorkspace(true);
    showToast(`Logged ${created.id}`);
  }

  async function handleReplyInquiry(id: string, reply: string) {
    await apiFetch(`/api/inquiries/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({reply, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast(`Reply sent for ${id}`);
  }

  async function handleConvertInquiry(
    id: string,
    options: {kind: TicketKind; priority: TicketPriority; assigneeId: string | null},
  ): Promise<string> {
    const res = await apiFetch(`/api/inquiries/${id}/convert`, {
      method: 'POST',
      body: JSON.stringify({...options, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    const data = (await res.json()) as {inquiry: UserInquiry; ticket: Ticket};
    await loadWorkspace(true);
    showToast(`Converted ${id} to ${data.ticket.id}`);
    return data.ticket.id;
  }

  async function handleUpdateInquiryState(id: string, triageState: UserInquiry['triageState']) {
    await apiFetch(`/api/inquiries/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({triageState, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast(`Updated ${id}`);
  }

  async function handleCreateProblem(payload: {
    title: string;
    description: string;
    priority: TicketPriority;
    rootCause: string;
    workaround: string;
    assetId: string | null;
  }) {
    const res = await apiFetch('/api/problems', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        ownerId: activeAgent?.id || null,
        actorName: activeAgent?.name,
        actorRole: activeAgent?.role,
      }),
    });
    const created = (await res.json()) as ProblemRecord;
    await loadWorkspace(true);
    showToast(`Logged ${created.id}`);
  }

  async function handleUpdateProblem(id: string, patch: Partial<ProblemRecord>) {
    await apiFetch(`/api/problems/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({...patch, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast(`Updated ${id}`);
  }

  async function handleCreateChange(payload: {
    title: string;
    description: string;
    implementationPlan: string;
    rollbackPlan: string;
    changeType: ChangeRecord['changeType'];
    risk: ChangeRecord['risk'];
    scheduledWindow: string;
    linkedProblemIds: string[];
    assetId: string | null;
  }) {
    const res = await apiFetch('/api/changes', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        ownerId: activeAgent?.id || null,
        actorName: activeAgent?.name,
        actorRole: activeAgent?.role,
      }),
    });
    const created = (await res.json()) as ChangeRecord;
    await loadWorkspace(true);
    showToast(`Submitted ${created.id}`);
  }

  async function handleUpdateChange(id: string, patch: Partial<ChangeRecord>) {
    await apiFetch(`/api/changes/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({...patch, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast(`Updated ${id}`);
  }

  async function handleDecideChangeStage(
    changeId: string,
    stageId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) {
    await apiFetch(`/api/changes/${changeId}/stages/${stageId}/decide`, {
      method: 'POST',
      body: JSON.stringify({
        decision,
        note,
        actorName: activeAgent?.name,
        actorRole: activeAgent?.role,
      }),
    });
    await loadWorkspace(true);
    showToast(`Recorded ${decision} stage decision on ${changeId}`);
  }

  async function handleCreateCatalogItem(payload: Omit<CatalogItem, 'id'>) {
    const res = await apiFetch('/api/catalog/items', {
      method: 'POST',
      body: JSON.stringify({...payload, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    const created = (await res.json()) as CatalogItem;
    await loadWorkspace(true);
    showToast(`Published offering ${created.name}`);
  }

  async function handleCreateCatalogRequest(payload: {
    catalogItemId: string;
    requesterName: string;
    department: string;
    formResponses: Record<string, string>;
    justification: string;
  }) {
    const res = await apiFetch('/api/catalog/requests', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        requesterEmail: activeAgent?.email || authUser?.email,
        actorName: activeAgent?.name,
        actorRole: activeAgent?.role,
      }),
    });
    const created = (await res.json()) as CatalogRequest;
    if (auth.currentUser) {
      mirrorRequestToFirestore(activeOrgIdRef.current, created).catch(() => {});
    }
    await loadWorkspace(true);
    showToast(`Submitted ${created.id}`);
  }

  async function handleDecideCatalogStage(
    reqId: string,
    stageId: string,
    decision: 'approved' | 'rejected',
  ) {
    await apiFetch(`/api/catalog/requests/${reqId}/stages/${stageId}/decide`, {
      method: 'POST',
      body: JSON.stringify({
        decision,
        actorName: activeAgent?.name,
        actorRole: activeAgent?.role,
      }),
    });
    await loadWorkspace(true);
    showToast(`Stage ${decision} on ${reqId}`);
  }

  async function handleToggleFulfilmentTask(reqId: string, taskId: string, completed: boolean) {
    await apiFetch(`/api/catalog/requests/${reqId}/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify({
        completed,
        actorName: activeAgent?.name,
        actorRole: activeAgent?.role,
      }),
    });
    await loadWorkspace(true);
  }

  async function handleCreateArticle(payload: {
    title: string;
    category: string;
    summary: string;
    content: string;
    tags?: string[];
    expiresAt?: string;
    status?: KnowledgeArticle['status'];
  }) {
    await apiFetch('/api/articles', {
      method: 'POST',
      body: JSON.stringify({...payload, authorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast('Saved knowledge base runbook');
  }

  async function handleUpdateArticle(id: string, patch: Partial<KnowledgeArticle>) {
    await apiFetch(`/api/articles/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
    await loadWorkspace(true);
    showToast(`Updated knowledge article ${id}`);
  }

  async function handleMarkHelpful(id: string) {
    const res = await apiFetch(`/api/articles/${id}/helpful`, {method: 'POST'});
    const updated = await res.json();
    setWorkspace((prev) =>
      prev ? {...prev, articles: prev.articles.map((a) => (a.id === id ? updated : a))} : prev,
    );
  }

  async function handleCreateAsset(payload: Omit<AssetItem, 'id'>) {
    const res = await apiFetch('/api/assets', {
      method: 'POST',
      body: JSON.stringify({...payload, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    const created = (await res.json()) as AssetItem;
    if (auth.currentUser) {
      mirrorAssetToFirestore(activeOrgIdRef.current, created).catch(() => {});
    }
    await loadWorkspace(true);
    showToast('Asset registered');
  }

  async function handleUpdateAssetStatus(id: string, status: AssetItem['status']) {
    await apiFetch(`/api/assets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({status, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast(`Asset ${id} updated`);
  }

  async function handleTransferAsset(
    id: string,
    payload: {
      employeeName: string;
      employeeEmail?: string;
      department: string;
      location: string;
      expectedReturnAt?: string;
      note?: string;
    },
  ) {
    await apiFetch(`/api/assets/${id}/transfer`, {method: 'POST', body: JSON.stringify(payload)});
    await loadWorkspace(true);
    showToast(`Transferred ${id} to ${payload.employeeName}`);
  }

  async function handleReturnAsset(id: string, location?: string) {
    await apiFetch(`/api/assets/${id}/return`, {method: 'POST', body: JSON.stringify({location})});
    await loadWorkspace(true);
    showToast(`Returned ${id} to stock`);
  }

  async function handleLogAssetMaintenance(
    id: string,
    payload: {summary: string; costUsd?: number; setMaintenanceStatus?: boolean},
  ) {
    await apiFetch(`/api/assets/${id}/maintenance`, {method: 'POST', body: JSON.stringify(payload)});
    await loadWorkspace(true);
    showToast(`Logged maintenance on ${id}`);
  }

  async function handleAuditAsset(id: string, location?: string, note?: string) {
    await apiFetch(`/api/assets/${id}/audit`, {method: 'POST', body: JSON.stringify({location, note})});
    await loadWorkspace(true);
    showToast(`Verified physical audit on ${id}`);
  }

  async function handleAddRelation(payload: {
    sourceAssetId: string;
    targetAssetId: string;
    relationType: CmdbRelation['relationType'];
  }) {
    await apiFetch('/api/cmdb/relations', {
      method: 'POST',
      body: JSON.stringify({...payload, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast('CMDB dependency mapped');
  }

  async function handleRemoveRelation(id: string) {
    await apiFetch(`/api/cmdb/relations/${id}`, {method: 'DELETE'});
    await loadWorkspace(true);
    showToast('CMDB dependency removed');
  }

  async function handleUpdatePolicy(
    id: string,
    updates: Partial<SlaPolicy>,
  ) {
    await apiFetch(`/api/sla/policies/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({...updates, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast('SLA policy updated');
  }

  async function handleCreateSlaCalendar(payload: {
    name: string;
    timezone: string;
    startHour: number;
    endHour: number;
    workdays: number[];
  }) {
    await apiFetch('/api/sla/calendars', {method: 'POST', body: JSON.stringify(payload)});
    await loadWorkspace(true);
    showToast(`Created calendar "${payload.name}"`);
  }

  async function handleAddHoliday(calId: string, payload: {date: string; name: string}) {
    await apiFetch(`/api/sla/calendars/${calId}/holidays`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    await loadWorkspace(true);
    showToast(`Added holiday ${payload.name}`);
  }

  async function handleDeleteHoliday(calId: string, holId: string) {
    await apiFetch(`/api/sla/calendars/${calId}/holidays/${holId}`, {method: 'DELETE'});
    await loadWorkspace(true);
    showToast('Removed holiday');
  }

  async function handleMarkNotificationRead(id: string) {
    await apiFetch(`/api/notifications/${id}/read`, {method: 'POST'});
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            notifications: (prev.notifications || []).map((n) =>
              n.id === id ? {...n, read: true} : n,
            ),
          }
        : prev,
    );
  }

  async function handleMarkAllNotificationsRead() {
    await apiFetch('/api/notifications/read-all', {method: 'POST'});
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            notifications: (prev.notifications || []).map((n) => ({...n, read: true})),
          }
        : prev,
    );
  }

  async function handleUpdateProfile(payload: {
    name: string;
    department: string;
    location: string;
    jobTitle: string;
    phone: string;
  }) {
    await apiFetch('/api/profile', {method: 'PATCH', body: JSON.stringify(payload)});
    await loadWorkspace(true);
    showToast('Profile updated');
  }

  async function handleUpdateOrgSettings(payload: {
    name?: string;
    timezone?: string;
    defaultLanguage?: 'en' | 'ar';
  }) {
    await apiFetch('/api/admin/org', {method: 'PATCH', body: JSON.stringify(payload)});
    await loadWorkspace(true);
    showToast('Organization defaults saved');
  }

  async function handleProvisionUser(payload: {
    name: string;
    email: string;
    password?: string;
    roleId: RoleId;
    team: string;
    department?: string;
    location?: string;
    jobTitle?: string;
  }) {
    await apiFetch('/api/admin/users', {method: 'POST', body: JSON.stringify(payload)});
    await loadWorkspace(true);
    showToast(`Provisioned ${payload.name} (${payload.roleId === 'employee' ? 'End User' : payload.roleId})`);
  }

  async function handleUpdateMemberRole(agentId: string, roleId: RoleId) {
    await apiFetch(`/api/admin/agents/${agentId}/role`, {
      method: 'PATCH',
      body: JSON.stringify({roleId}),
    });
    await loadWorkspace(true);
    showToast('Updated member role');
  }

  async function handleDeleteMember(agentId: string) {
    await apiFetch(`/api/admin/agents/${agentId}`, {method: 'DELETE'});
    await loadWorkspace(true);
    showToast('Removed user from workspace');
  }

  async function handleRevokeInvitation(invId: string) {
    await apiFetch(`/api/admin/invitations/${invId}`, {method: 'DELETE'});
    await loadWorkspace(true);
    showToast('Revoked invitation link');
  }

  async function handleCreateDepartment(payload: Omit<DepartmentRecord, 'id'>) {
    await apiFetch('/api/admin/departments', {method: 'POST', body: JSON.stringify(payload)});
    await loadWorkspace(true);
    showToast(`Added department ${payload.name}`);
  }

  async function handleDeleteDepartment(id: string) {
    await apiFetch(`/api/admin/departments/${id}`, {method: 'DELETE'});
    await loadWorkspace(true);
    showToast('Removed department');
  }

  async function handleCreateLocation(payload: Omit<LocationRecord, 'id'>) {
    await apiFetch('/api/admin/locations', {method: 'POST', body: JSON.stringify(payload)});
    await loadWorkspace(true);
    showToast(`Added location ${payload.name}`);
  }

  async function handleDeleteLocation(id: string) {
    await apiFetch(`/api/admin/locations/${id}`, {method: 'DELETE'});
    await loadWorkspace(true);
    showToast('Removed location');
  }

  async function handleCreateSupportGroup(payload: Omit<SupportGroupRecord, 'id'>) {
    await apiFetch('/api/admin/support-groups', {method: 'POST', body: JSON.stringify(payload)});
    await loadWorkspace(true);
    showToast(`Added support group ${payload.name}`);
  }

  async function handleDeleteSupportGroup(id: string) {
    await apiFetch(`/api/admin/support-groups/${id}`, {method: 'DELETE'});
    await loadWorkspace(true);
    showToast('Removed support group');
  }

  async function handleCreateVendor(payload: Omit<VendorRecord, 'id'>) {
    await apiFetch('/api/admin/vendors', {method: 'POST', body: JSON.stringify(payload)});
    await loadWorkspace(true);
    showToast(`Added vendor ${payload.name}`);
  }

  async function handleDeleteVendor(id: string) {
    await apiFetch(`/api/admin/vendors/${id}`, {method: 'DELETE'});
    await loadWorkspace(true);
    showToast('Removed vendor');
  }

  async function handleTogglePermission(
    roleId: RoleId,
    pageKey: PageKey,
    action: PermissionAction,
    value: boolean,
  ) {
    const res = await apiFetch('/api/permissions', {
      method: 'PATCH',
      body: JSON.stringify({
        roleId,
        pageKey,
        action,
        value,
        actorName: activeAgent?.name,
        actorRole: activeAgent?.role,
      }),
    });
    const matrix = (await res.json()) as PermissionMatrix;
    setWorkspace((prev) => (prev ? {...prev, permissionMatrix: matrix} : prev));
    await loadWorkspace(true);
    showToast(`Updated ${roleId} ${pageKey} permission`);
  }

  async function handleToggleAgentSeat(agentId: string, activeSeat: boolean) {
    await apiFetch(`/api/agents/${agentId}/seat`, {
      method: 'PATCH',
      body: JSON.stringify({activeSeat, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    await loadWorkspace(true);
    showToast(`Agent seat ${activeSeat ? 'activated' : 'deactivated'}`);
  }

  async function handleBillingCheckout(planId: PlanTierId, interval: BillingInterval) {
    const res = await apiFetch('/api/billing/checkout', {
      method: 'POST',
      body: JSON.stringify({planId, interval, actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    const data = (await res.json()) as {mode: 'whop' | 'sandbox'; url?: string; message?: string};
    if (data.mode === 'whop' && data.url && /^https:\/\//i.test(data.url)) {
      window.location.assign(data.url);
      return;
    }
    await loadWorkspace(true);
    showToast(data.message || `Updated plan to ${planId}`);
  }

  async function handleBillingPortal() {
    const res = await apiFetch('/api/billing/portal', {
      method: 'POST',
      body: JSON.stringify({actorName: activeAgent?.name, actorRole: activeAgent?.role}),
    });
    const data = (await res.json()) as {mode: 'whop' | 'sandbox'; url?: string; message?: string};
    if (data.mode === 'whop' && data.url && /^https:\/\//i.test(data.url)) {
      window.location.assign(data.url);
      return;
    }
    showToast(data.message || 'Whop billing portal session checked.');
  }

  async function handleSubmitCsat(ticketId: string, score: 1 | 2 | 3 | 4 | 5, note: string) {
    const res = await apiFetch(`/api/tickets/${ticketId}/feedback`, {
      method: 'POST',
      body: JSON.stringify({score, note}),
    });
    const updated = (await res.json()) as Ticket;
    setWorkspace((prev) =>
      prev ? {...prev, tickets: prev.tickets.map((t) => (t.id === ticketId ? updated : t))} : prev,
    );
    showToast(`Recorded ${score}/5 satisfaction score on ${ticketId}`);
  }

  async function handleCreateAutomationRule(payload: {
    name: string;
    matchKeyword: string;
    matchCategory: string;
    matchKind: TicketKind | 'any';
    actionTeam: string;
    actionPriority?: TicketPriority;
    actionAssigneeId: string | null;
  }) {
    const res = await apiFetch('/api/automation-rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const created = await res.json();
    await loadWorkspace(true);
    showToast(`Saved routing rule ${created.id}`);
  }

  async function handleToggleAutomationRule(id: string, enabled: boolean) {
    await apiFetch(`/api/automation-rules/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({enabled}),
    });
    await loadWorkspace(true);
    showToast(`Rule ${id} ${enabled ? 'enabled' : 'paused'}`);
  }

  async function handleDeleteAutomationRule(id: string) {
    await apiFetch(`/api/automation-rules/${id}`, {method: 'DELETE'});
    await loadWorkspace(true);
    showToast(`Deleted rule ${id}`);
  }

  async function handleCreateCannedResponse(payload: {
    title: string;
    category: string;
    body: string;
  }) {
    const res = await apiFetch('/api/canned-responses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    const created = await res.json();
    await loadWorkspace(true);
    showToast(`Added macro "${created.title}"`);
  }

  async function handleDeleteCannedResponse(id: string) {
    await apiFetch(`/api/canned-responses/${id}`, {method: 'DELETE'});
    await loadWorkspace(true);
    showToast('Removed canned macro');
  }

  async function handleEvaluateSla() {
    const res = await apiFetch('/api/sla/evaluate', {method: 'POST'});
    const summary = (await res.json()) as {
      evaluated: number;
      updatedCount: number;
      breachedCount: number;
      atRiskCount: number;
    };
    await loadWorkspace(true);
    showToast(
      `Evaluated ${summary.evaluated} tickets · ${summary.breachedCount} breached · ${summary.atRiskCount} at risk`,
    );
  }

  const unreadNotifsCount = useMemo(
    () => (workspace?.notifications || []).filter((n) => !n.read).length,
    [workspace],
  );

  const pendingApprovalsCount = useMemo(() => {
    if (!workspace) return 0;
    const reqPending = workspace.catalogRequests.filter(
      (r) => r.status !== 'rejected' && r.approvalStages.some((s) => s.status === 'pending'),
    ).length;
    const chgPending = workspace.changes.filter(
      (c) => c.status !== 'rejected' && c.approvalStages.some((s) => s.status === 'pending'),
    ).length;
    return reqPending + chgPending;
  }, [workspace]);

  const isEndUser = normalizeEnterpriseRole(activeRoleId) === 'employee';

  const navGroups: Array<{
    groupLabel: string;
    items: Array<{
      key: PageKey;
      label: string;
      icon: typeof LayoutDashboard;
      count?: number;
    }>;
  }> = isEndUser
    ? [
        {
          groupLabel: 'End User Portal',
          items: [
            {key: 'portal', label: t('page_portal'), icon: Home},
            {key: 'tickets', label: 'My Tickets', icon: TicketIcon, count: activeTicketsCount},
            {key: 'catalog', label: t('page_catalog'), icon: PackageCheck},
            {key: 'ai_assistant', label: t('page_ai_assistant'), icon: Bot},
            {key: 'chat', label: 'Live Support Chat', icon: MessageCircle, count: activeChatsCount},
            {key: 'kb', label: t('page_kb'), icon: BookOpen},
            {key: 'assets_cmdb', label: 'My Devices', icon: Database},
          ],
        },
        {
          groupLabel: 'Account & Help',
          items: [
            {key: 'notifications', label: t('page_notifications'), icon: Bell, count: unreadNotifsCount},
            {key: 'profile', label: t('page_profile'), icon: UserIcon},
            {key: 'docs', label: t('page_docs'), icon: BookOpen},
          ],
        },
      ]
    : [
        {
          groupLabel: t('nav_core'),
          items: [
            {key: 'overview', label: t('page_overview'), icon: LayoutDashboard},
            {key: 'portal', label: t('page_portal'), icon: Home},
            {key: 'ai_assistant', label: t('page_ai_assistant'), icon: Bot},
            {key: 'tickets', label: t('page_tickets'), icon: TicketIcon, count: activeTicketsCount},
            {key: 'incidents', label: t('page_incidents'), icon: AlertTriangle, count: incidentsCount},
            {key: 'chat', label: t('page_chat'), icon: MessageCircle, count: activeChatsCount},
            {key: 'inquiries', label: t('page_inquiries'), icon: Inbox, count: pendingInquiriesCount},
          ],
        },
        {
          groupLabel: t('nav_itsm'),
          items: [
            {key: 'catalog', label: t('page_catalog'), icon: PackageCheck},
            {key: 'approvals', label: t('page_approvals'), icon: CheckSquare, count: pendingApprovalsCount},
            {key: 'sla', label: t('page_sla'), icon: Clock},
            {key: 'problems', label: t('page_problems'), icon: AlertOctagon},
            {key: 'changes', label: t('page_changes'), icon: GitPullRequest, count: pendingChangesCount},
            {key: 'automation', label: t('page_automation'), icon: Workflow, count: workspace?.automationRules?.length},
          ],
        },
        {
          groupLabel: t('nav_assets'),
          items: [
            {key: 'assets_cmdb', label: t('page_assets_cmdb'), icon: Database},
            {key: 'cmdb', label: t('page_cmdb'), icon: Network},
            {key: 'kb', label: t('page_kb'), icon: BookOpen},
            {key: 'notifications', label: t('page_notifications'), icon: Bell, count: unreadNotifsCount},
            {key: 'reports', label: t('page_reports'), icon: BarChart3},
          ],
        },
        {
          groupLabel: t('nav_admin'),
          items: [
            {key: 'admin', label: t('page_admin'), icon: Settings},
            {key: 'team', label: t('page_team'), icon: Users},
            {key: 'governance', label: t('page_governance'), icon: ShieldCheck},
            {key: 'billing', label: t('page_billing'), icon: CreditCard},
            {key: 'profile', label: t('page_profile'), icon: UserIcon},
            {key: 'docs', label: t('page_docs'), icon: BookOpen},
          ],
        },
      ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const activeNavMeta = allNavItems.find((n) => n.key === activeTab);
  const breadcrumbLabel =
    activeTab === 'tickets' && selectedTicketId
      ? `${t('page_tickets')} / ${selectedTicketId}`
      : activeNavMeta?.label || t('page_overview');

  useEffect(() => {
    if (viewMode === 'landing') {
      const titles: Record<PublicPageSlug, string> = {
        home: 'OpslyDesk — Enterprise ITSM Platform',
        capabilities: 'Capabilities · OpslyDesk',
        solutions: 'Solutions · OpslyDesk',
        pricing: 'Pricing & Allowances · OpslyDesk',
        security: 'Security & Governance · OpslyDesk',
        docs: 'Documentation · OpslyDesk',
      };
      document.title = titles[publicPage];
    } else if (viewMode === 'auth') {
      document.title =
        authMode === 'register'
          ? 'Create Organization Workspace · OpslyDesk'
          : authMode === 'invite'
            ? 'Accept Invitation · OpslyDesk'
            : authMode === 'forgot_password'
              ? 'Reset Password · OpslyDesk'
              : 'Sign In · OpslyDesk';
    } else {
      document.title = `${breadcrumbLabel} · ${workspace?.organization.name || 'OpslyDesk'}`;
    }
  }, [viewMode, publicPage, authMode, breadcrumbLabel, workspace]);

  const hasViewAccess = workspace ? canPerm(activeTab, 'view') : true;

  const renderToast = () => (
    <AnimatePresence>
      {toastMessage && (
        <motion.div
          key={toastMessage}
          role="status"
          initial={{opacity: 0, y: 12, scale: 0.96}}
          animate={{opacity: 1, y: 0, scale: 1}}
          exit={{opacity: 0, y: 8, scale: 0.96}}
          transition={{duration: 0.2, ease: OPSLY_EASE}}
          className="fixed bottom-20 md:bottom-5 end-5 z-50 px-4 py-2.5 bg-[#0B1120] border border-white/10 text-white text-xs font-medium rounded-lg shadow-[0_16px_40px_-12px_rgba(11,17,32,0.45)]"
        >
          {toastMessage}
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <MotionConfig reducedMotion="user">
      <AppPreloader
        visible={initialBooting}
        label={viewMode === 'app' ? 'Connecting tenant workspace' : 'Initializing OpslyDesk platform'}
      />
      <RouteProgressBar active={routeTransitioning || (loading && viewMode === 'app')} />

      <AnimatePresence mode="wait" initial={false}>
        {viewMode === 'landing' ? (
          <motion.div
            key="area-landing"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.2, ease: OPSLY_EASE}}
          >
            <PublicPageRouter
              currentPage={publicPage}
              plans={publicPlans}
              demoWorkspaceClaimed={demoWorkspaceClaimed}
              demoOrgName={demoOrgName}
              onNavigate={(route) => navigate(route)}
            />
          </motion.div>
        ) : viewMode === 'auth' || !authToken ? (
          <motion.div
            key="area-auth"
            initial={{opacity: 0, y: 8}}
            animate={{opacity: 1, y: 0}}
            exit={{opacity: 0, y: -6}}
            transition={{duration: 0.22, ease: OPSLY_EASE}}
          >
            <AuthPage
              initialMode={authMode}
              initialPlanId={authPlanId}
              initialInviteToken={pendingInviteToken}
              demoWorkspaceClaimed={demoWorkspaceClaimed}
              demoOrgName={demoOrgName}
              oauthProviders={oauthProviders}
              onModeChange={(nextMode) =>
                navigate({
                  area: 'auth',
                  mode: nextMode,
                  planId: nextMode === 'register' ? authPlanId : undefined,
                  inviteToken: nextMode === 'invite' ? pendingInviteToken : undefined,
                })
              }
              onBackToLanding={() => navigate({area: 'public', page: 'home'})}
              onLogin={handleLogin}
              onRegister={handleRegister}
              onAcceptInvite={handleAcceptInvite}
              onClaimDemo={handleClaimDemo}
              onOAuthComplete={handleOAuthComplete}
              onFirebaseAuth={handleFirebaseAuth}
            />
          </motion.div>
        ) : (
          <motion.div
            key="area-app"
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.22, ease: OPSLY_EASE}}
            className="h-[100dvh] overflow-hidden flex bg-[#F6F7F9] text-slate-950"
          >
            <AnimatePresence>
              {mobileMenuOpen && (
                <motion.div
                  key="mobile-backdrop"
                  initial={{opacity: 0}}
                  animate={{opacity: 1}}
                  exit={{opacity: 0}}
                  transition={{duration: 0.18, ease: OPSLY_EASE}}
                  className="fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-[2px] lg:hidden"
                  onClick={() => setMobileMenuOpen(false)}
                />
              )}
            </AnimatePresence>

      {/* Fixed Collapsible Left Workspace Sidebar with Independent Scroll */}
      <aside
        className={`fixed inset-y-0 start-0 z-50 h-full overflow-hidden bg-[#0B1120] bg-arch-grid-dark border-e border-white/[0.08] text-slate-300 flex flex-col shrink-0 transition-all lg:static ${
          sidebarCollapsed ? 'lg:w-[72px]' : 'w-64'
        } ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full lg:translate-x-0 lg:rtl:translate-x-0'
        }`}
      >
        <div className="h-14 px-4 border-b border-white/[0.08] flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => {
              navigate({area: 'app', page: isEndUser ? 'portal' : 'overview', ticketId: null});
              setMobileMenuOpen(false);
            }}
            className="text-[17px] font-extrabold tracking-tight text-white font-display whitespace-nowrap shrink-0 inline-flex items-center gap-2.5 cursor-pointer"
          >
            <img
              src="/assets/aistudio/opslydesk-logo_4b82d315.png"
              alt="OpslyDesk logo"
              referrerPolicy="no-referrer"
              className="w-7 h-7 object-contain shrink-0"
            />
            {!sidebarCollapsed && <span>{t('brand')}</span>}
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden lg:inline-flex p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.06] rounded-md transition-colors cursor-pointer"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4 rtl:rotate-180" />
            ) : (
              <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md cursor-pointer"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav
          className="flex-1 min-h-0 px-2.5 py-4 space-y-5 overflow-y-auto overscroll-contain sidebar-scroll"
          aria-label="Workspace Navigation"
        >
          {navGroups.map((group) => {
            const visibleItems = group.items.filter((it) =>
              workspace ? canPerm(it.key, 'view') : true,
            );
            if (visibleItems.length === 0) return null;
            return (
              <div key={group.groupLabel} className="space-y-1">
                {!sidebarCollapsed && (
                  <div className="px-3 pb-1 text-[10px] font-mono font-semibold uppercase tracking-[0.1em] text-slate-500">
                    {group.groupLabel}
                  </div>
                )}
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      title={sidebarCollapsed ? item.label : undefined}
                      onClick={() => {
                        navigate({area: 'app', page: item.key, ticketId: null});
                        setMobileMenuOpen(false);
                      }}
                      className={`relative w-full px-3 py-2 rounded-lg text-[13px] font-medium flex items-center ${
                        sidebarCollapsed ? 'justify-center' : 'justify-between gap-2'
                      } transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        active
                          ? 'text-white'
                          : 'text-slate-300 hover:text-white hover:bg-white/[0.06]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sidebar-active-indicator"
                          transition={{type: 'spring', stiffness: 460, damping: 36}}
                          className="absolute inset-0 rounded-lg bg-blue-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.2),0_4px_12px_-2px_rgba(37,99,235,0.38)] pointer-events-none"
                          aria-hidden="true"
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-2.5">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                        {!sidebarCollapsed && <span>{item.label}</span>}
                      </span>
                      {!sidebarCollapsed && typeof item.count === 'number' && item.count > 0 && (
                        <span
                          className={`relative z-10 font-mono text-[11px] tabular-nums ${
                            active ? 'text-blue-100' : 'text-slate-500'
                          }`}
                        >
                          {item.count}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </nav>

        {/* Organization Workspace Switcher & Active Member Session */}
        {workspace && activeAgent && !sidebarCollapsed && (
          <div className="p-3.5 border-t border-white/[0.08] bg-slate-950/75 space-y-3 shrink-0">
            <div>
              <div className="flex items-center justify-between text-[11px] font-medium text-slate-400 mb-1.5">
                <span className="inline-flex items-center gap-1.5 font-mono uppercase tracking-[0.06em] text-[10px]">
                  <Building2 className="w-3 h-3 text-blue-400" />
                  {t('workspace')}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setOrgModalMode('signup');
                    setOrgModalOpen(true);
                  }}
                  className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                >
                  + New Org
                </button>
              </div>
              <select
                aria-label="Organization workspace login"
                value={workspace.organization.id}
                onChange={(e) => handleSwitchOrg(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-medium border border-slate-700/90 rounded-lg bg-slate-900/90 text-slate-100 focus:outline-none focus:border-blue-500 transition-colors"
              >
                {workspace.availableOrganizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="pt-2.5 border-t border-white/[0.07] space-y-2.5">
              <button
                type="button"
                onClick={() => {
                  navigate({area: 'app', page: 'profile', ticketId: null});
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-2.5 text-start hover:bg-white/[0.06] p-1.5 rounded-lg transition-colors cursor-pointer"
              >
                <AgentAvatar name={activeAgent.name} src={activeAgent.avatar} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-white truncate">
                    {activeAgent.name}
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {activeAgent.role} · {activeAgent.team}
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-900/90 border border-slate-700/90 rounded-lg hover:bg-slate-800 hover:text-white transition-colors inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t('btn_sign_out')}</span>
              </button>
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Shell with Independent Scroll */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <header className="z-20 h-14 bg-white/92 backdrop-blur-xl border-b border-slate-200/85 px-4 sm:px-6 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-[#0B1120] hover:bg-slate-100 rounded-md cursor-pointer"
              aria-label="Open navigation"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-xs sm:text-sm text-slate-500 truncate flex items-center">
              <span className="font-semibold text-[#0B1120]">
                {workspace ? workspace.organization.name : t('brand')}
              </span>
              <span className="mx-2 text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="text-slate-600 font-medium">{breadcrumbLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 relative">
            {!isEndUser && workspace && (
              <div className="hidden xl:flex ops-segmented me-1">
                {canPerm('admin', 'view') && (
                  <button
                    type="button"
                    onClick={() => navigate({area: 'app', page: 'admin', ticketId: null})}
                    className={`ops-segmented-btn ${
                      activeTab === 'admin' ? 'ops-segmented-btn-active' : ''
                    }`}
                  >
                    Admin Panel
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => navigate({area: 'app', page: 'overview', ticketId: null})}
                  className={`ops-segmented-btn ${
                    activeTab !== 'admin' && activeTab !== 'portal'
                      ? 'ops-segmented-btn-active'
                      : ''
                  }`}
                >
                  Operations
                </button>
                <button
                  type="button"
                  onClick={() => navigate({area: 'app', page: 'portal', ticketId: null})}
                  className={`ops-segmented-btn ${
                    activeTab === 'portal' ? 'ops-segmented-btn-active' : ''
                  }`}
                >
                  End User
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              className="hidden md:inline-flex items-center justify-between gap-4 px-3 py-1.5 text-xs text-slate-500 bg-slate-100/80 border border-slate-200/90 rounded-lg hover:border-slate-300 hover:bg-white hover:text-[#0B1120] transition-all cursor-pointer"
            >
              <span className="inline-flex items-center gap-2">
                <Search className="w-3.5 h-3.5 text-slate-400" />
                <span>{t('btn_search')}</span>
              </span>
              <kbd className="font-mono text-[10px] px-1.5 py-0.5 bg-white border border-slate-200/90 rounded text-slate-500 shadow-[0_1px_0_rgba(15,23,42,0.06)]">
                ⌘K
              </kbd>
            </button>

            <PWAInstallButton compact />

            {/* EN / AR RTL Language Switcher */}
            <button
              type="button"
              onClick={toggleLang}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300/90 rounded-lg hover:bg-slate-50 hover:border-slate-400 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              aria-label="Toggle language"
            >
              <Globe className="w-3.5 h-3.5 text-blue-700" />
              <span>{lang === 'en' ? 'العربية' : 'EN'}</span>
            </button>

            {/* Notification Bell + Drawer */}
            <button
              type="button"
              onClick={() => setNotifDrawerOpen((o) => !o)}
              className="relative p-2 text-slate-600 bg-white border border-slate-300/90 rounded-lg hover:bg-slate-50 hover:border-slate-400 transition-colors cursor-pointer"
              aria-label="Notification Center"
            >
              <Bell className="w-4 h-4" />
              {unreadNotifsCount > 0 && (
                <span className="absolute -top-1 -end-1 min-w-[18px] h-[18px] px-1 bg-red-600 text-white text-[10px] font-mono font-bold rounded flex items-center justify-center shadow-xs">
                  {unreadNotifsCount}
                </span>
              )}
            </button>

            <AnimatePresence>
              {notifDrawerOpen && workspace && (
                <motion.div
                  key="notif-drawer"
                  initial={{opacity: 0, y: 8, scale: 0.98}}
                  animate={{opacity: 1, y: 0, scale: 1}}
                  exit={{opacity: 0, y: 6, scale: 0.98}}
                  transition={{duration: 0.16, ease: OPSLY_EASE}}
                  className="absolute top-12 end-0 w-80 sm:w-96 bg-white border border-slate-200/95 rounded-xl shadow-[0_24px_48px_-16px_rgba(11,17,32,0.22)] z-40 overflow-hidden"
                >
                  <div className="ops-panel-header">
                    <span className="text-xs font-bold text-[#0B1120]">
                      {t('page_notifications')} ({unreadNotifsCount})
                    </span>
                    <div className="flex items-center gap-2.5">
                      {unreadNotifsCount > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllNotificationsRead}
                          className="text-[11px] font-semibold text-blue-700 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCheck className="w-3 h-3" />
                          Read all
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setNotifDrawerOpen(false);
                          navigate({area: 'app', page: 'notifications', ticketId: null});
                        }}
                        className="text-[11px] font-medium text-slate-600 hover:text-[#0B1120] hover:underline cursor-pointer"
                      >
                        View all
                      </button>
                    </div>
                  </div>
                  <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                    {(workspace.notifications || []).slice(0, 6).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={async () => {
                          if (!n.read) await handleMarkNotificationRead(n.id);
                          setNotifDrawerOpen(false);
                          if (n.entityModule) {
                            navigate({
                              area: 'app',
                              page: n.entityModule,
                              ticketId: n.entityModule === 'tickets' ? n.entityId || null : null,
                            });
                          }
                        }}
                        className={`w-full text-start px-4 py-3 hover:bg-slate-50 cursor-pointer block transition-colors ${
                          n.read ? '' : 'bg-blue-50/45'
                        }`}
                      >
                        <div className="text-xs font-semibold text-[#0B1120]">{n.title}</div>
                        <div className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{n.message}</div>
                      </button>
                    ))}
                    {(!workspace.notifications || workspace.notifications.length === 0) && (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No notifications yet.
                      </div>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {canPerm('tickets', 'create') && (
              <button
                type="button"
                onClick={() => setNewTicketOpen(true)}
                className="ops-btn-primary px-3.5 py-2"
              >
                <Plus className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('btn_new_ticket')}</span>
              </button>
            )}
          </div>
        </header>

        <div
          ref={mainScrollRef}
          className="flex-1 min-h-0 overflow-y-auto overscroll-contain main-scroll"
        >
          <main className="p-4 sm:p-7 pb-24 md:pb-8 max-w-[1440px] w-full mx-auto">
          {error ? (
            <div className="surface-elevated border-red-200 rounded-xl p-6 text-center max-w-md mx-auto mt-10">
              <div className="text-sm font-semibold text-red-700">Unable to load service desk</div>
              <p className="text-xs text-slate-600 mt-1">{error}</p>
              <button
                type="button"
                onClick={() => loadWorkspace()}
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0B1120] rounded-md cursor-pointer"
              >
                Retry Connection
              </button>
            </div>
          ) : loading || !workspace || !activeAgent ? (
            <motion.div
              initial={{opacity: 0}}
              animate={{opacity: 1}}
              transition={{duration: 0.18}}
              className="space-y-6"
            >
              <div className="flex items-center justify-between gap-4">
                <div className="h-8 w-64 rounded-md skeleton-shimmer" />
                <div className="h-8 w-32 rounded-md skeleton-shimmer" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div key={n} className="h-28 surface-elevated rounded-xl p-5 flex flex-col justify-between">
                    <div className="h-3.5 w-24 rounded skeleton-shimmer" />
                    <div className="h-7 w-16 rounded skeleton-shimmer" />
                  </div>
                ))}
              </div>
              <div className="h-72 surface-elevated rounded-xl p-6 space-y-4">
                <div className="h-4 w-48 rounded skeleton-shimmer" />
                <div className="h-44 w-full rounded-lg skeleton-shimmer" />
              </div>
            </motion.div>
          ) : !hasViewAccess ? (
            <div className="surface-elevated rounded-xl p-10 text-center max-w-lg mx-auto mt-10">
              <Lock className="w-7 h-7 text-slate-400 mx-auto mb-3" />
              <h2 className="text-base font-bold text-[#0B1120]">
                Access Restricted by Permission Matrix
              </h2>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                Your role <strong>{activeAgent.role}</strong> ({activeRoleId}) does not currently have
                view permission for <strong>{activeNavMeta?.label}</strong>.
              </p>
              <button
                type="button"
                onClick={() =>
                  navigate({
                    area: 'app',
                    page:
                      normalizeEnterpriseRole(activeRoleId) === 'employee' ? 'portal' : 'overview',
                    ticketId: null,
                  })
                }
                className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#0B1120] rounded-md cursor-pointer"
              >
                Return Home
              </button>
            </div>
          ) : (
            <AppPageRouter
              activeTab={activeTab}
              selectedTicketId={selectedTicketId}
              workspace={workspace}
              activeAgent={activeAgent}
              activeRoleId={activeRoleId}
              wsConnected={wsConnected}
              canPerm={canPerm}
              apiFetch={apiFetch}
              loadWorkspace={loadWorkspace}
              showToast={showToast}
              navigate={(route) => navigate(route)}
              openTicketInWorkspace={openTicketInWorkspace}
              onOpenNewTicket={() => setNewTicketOpen(true)}
              onOpenJoinToken={(token) => {
                setPendingInviteToken(token);
                setOrgModalMode('accept_invite');
                setOrgModalOpen(true);
              }}
              handlers={{
                onUpdateTicket: handleUpdateTicket,
                onEscalateTicket: handleEscalateTicket,
                onReopenTicket: handleReopenTicket,
                onLinkTickets: handleLinkTickets,
                onBulkUpdateTickets: handleBulkUpdateTickets,
                onAddComment: handleAddComment,
                onToggleWatcher: handleToggleWatcher,
                onUploadAttachment: handleUploadAttachment,
                onDownloadAttachment: handleDownloadAttachment,
                onSubmitCsat: handleSubmitCsat,
                onMergeTickets: handleMergeTickets,
                onStartChatThread: handleStartChatThread,
                onSendChatMessage: handleSendChatMessage,
                onConvertChatToTicket: handleConvertChatToTicket,
                onResolveChatThread: handleResolveChatThread,
                onCreateInquiry: handleCreateInquiry,
                onReplyInquiry: handleReplyInquiry,
                onConvertInquiry: handleConvertInquiry,
                onUpdateInquiryState: handleUpdateInquiryState,
                onCreateProblem: handleCreateProblem,
                onUpdateProblem: handleUpdateProblem,
                onCreateChange: handleCreateChange,
                onUpdateChange: handleUpdateChange,
                onDecideChangeStage: handleDecideChangeStage,
                onCreateCatalogItem: handleCreateCatalogItem,
                onCreateCatalogRequest: handleCreateCatalogRequest,
                onDecideCatalogStage: handleDecideCatalogStage,
                onToggleFulfilmentTask: handleToggleFulfilmentTask,
                onEvaluateSla: handleEvaluateSla,
                onUpdatePolicy: handleUpdatePolicy,
                onCreateSlaCalendar: handleCreateSlaCalendar,
                onAddHoliday: handleAddHoliday,
                onDeleteHoliday: handleDeleteHoliday,
                onCreateAsset: handleCreateAsset,
                onUpdateAssetStatus: handleUpdateAssetStatus,
                onTransferAsset: handleTransferAsset,
                onReturnAsset: handleReturnAsset,
                onLogAssetMaintenance: handleLogAssetMaintenance,
                onAuditAsset: handleAuditAsset,
                onAddRelation: handleAddRelation,
                onRemoveRelation: handleRemoveRelation,
                onCreateArticle: handleCreateArticle,
                onUpdateArticle: handleUpdateArticle,
                onMarkHelpful: handleMarkHelpful,
                onMarkNotificationRead: handleMarkNotificationRead,
                onMarkAllNotificationsRead: handleMarkAllNotificationsRead,
                onCreateAutomationRule: handleCreateAutomationRule,
                onToggleAutomationRule: handleToggleAutomationRule,
                onDeleteAutomationRule: handleDeleteAutomationRule,
                onCreateCannedResponse: handleCreateCannedResponse,
                onDeleteCannedResponse: handleDeleteCannedResponse,
                onUpdateOrgSettings: handleUpdateOrgSettings,
                onProvisionUser: handleProvisionUser,
                onUpdateMemberRole: handleUpdateMemberRole,
                onDeleteMember: handleDeleteMember,
                onRevokeInvitation: handleRevokeInvitation,
                onCreateDepartment: handleCreateDepartment,
                onDeleteDepartment: handleDeleteDepartment,
                onCreateLocation: handleCreateLocation,
                onDeleteLocation: handleDeleteLocation,
                onCreateSupportGroup: handleCreateSupportGroup,
                onDeleteSupportGroup: handleDeleteSupportGroup,
                onCreateVendor: handleCreateVendor,
                onDeleteVendor: handleDeleteVendor,
                onCreateTeam: handleCreateTeam,
                onCreateCategory: handleCreateCategory,
                onCreateInvitation: handleCreateInvitation,
                onTogglePermission: handleTogglePermission,
                onBillingCheckout: handleBillingCheckout,
                onBillingPortal: handleBillingPortal,
                onToggleAgentSeat: handleToggleAgentSeat,
                onUpdateProfile: handleUpdateProfile,
              }}
            />
          )}
          </main>
        </div>
      </div>

      {/* Mobile-First Bottom Thumb Navigation (< md) */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 h-16 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center"
      >
        {(
          [
            {key: 'portal', label: 'Portal', icon: Home},
            {key: 'tickets', label: 'Tickets', icon: TicketIcon},
            {key: 'ai_assistant', label: 'AI Help', icon: Bot},
            {key: 'assets_cmdb', label: 'Assets', icon: Database},
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => navigate({area: 'app', page: item.key, ticketId: null})}
              className={`h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer ${
                active ? 'text-blue-700' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="h-full min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-600 cursor-pointer"
        >
          <Menu className="w-4 h-4" />
          <span>Menu</span>
        </button>
      </nav>

      {workspace && (
        <>
          <NewTicketModal
            open={newTicketOpen}
            agents={workspace.agents}
            assets={workspace.assets}
            teams={workspace.teams}
            categories={workspace.categories}
            onApiFetch={apiFetch}
            onClose={() => setNewTicketOpen(false)}
            onCreate={handleCreateTicket}
          />
          <OrgSignupModal
            open={orgModalOpen}
            initialMode={orgModalMode}
            initialInviteToken={pendingInviteToken}
            signedInEmail={authUser?.email}
            onClose={() => setOrgModalOpen(false)}
            onSignupOrg={handleSignupOrg}
            onAcceptInvite={handleAcceptInvite}
          />
          <CommandPalette
            open={commandOpen}
            workspace={workspace}
            onClose={() => setCommandOpen(false)}
            onNavigate={(tab, ticketId) => {
              navigate({area: 'app', page: tab, ticketId: ticketId ?? null});
            }}
          />
        </>
      )}

          </motion.div>
        )}
      </AnimatePresence>

      <OfflineIndicator message={t('offline_banner')} />
      {renderToast()}
    </MotionConfig>
  );
}
