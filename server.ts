import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import {fileURLToPath} from 'url';
import {WebSocket, WebSocketServer} from 'ws';
import {
  createDefaultPermissionMatrix,
  createFreshOrganizationWorkspace,
  createInitialWorkspace,
  createSeededReferenceData,
  SUBSCRIPTION_PLANS,
} from './server/seedData.ts';
import {
  applyTicketPauseResume,
  computeTicketDeadlines,
  evaluateTicketSlaState,
  runWorkspaceSlaEvaluation,
} from './server/slaEngine.ts';
import {
  runItSupportAssistantRag,
  selectApprovedKnowledgeArticles,
} from './server/geminiRag.ts';
import {buildWhopCheckoutPayload, verifyWhopWebhookSignature} from './server/whopBilling.ts';
import {
  buildEnterprisePermissionMatrix,
  calculateItilPriority,
  canAccessAsset,
  canAccessCatalogRequest,
  canAccessTicket,
  lifecycleToTicketStatus,
  normalizeEnterpriseRole,
  roleDisplayLabel,
  ticketStatusToLifecycle,
} from './src/lib/rbac.ts';
import type {
  Agent,
  AiActivityLog,
  AssetAssignmentLog,
  AssetItem,
  AssetMaintenanceLog,
  AuditEntry,
  AuthUser,
  AutomationRule,
  BillingInterval,
  BusinessCalendar,
  CatalogItem,
  CatalogRequest,
  ChangeRecord,
  ChatMessage,
  ChatThread,
  CmdbRelation,
  DepartmentRecord,
  IncidentLifecycleStatus,
  KnowledgeArticle,
  KnowledgeArticleStatus,
  LocationRecord,
  NotificationItem,
  OrganizationInvitation,
  PageKey,
  PermissionAction,
  PermissionMatrix,
  PlanTierId,
  ProblemRecord,
  RoleId,
  SlaState,
  SupportGroupRecord,
  Ticket,
  TicketAttachment,
  TicketComment,
  TicketImpact,
  TicketKind,
  TicketPriority,
  TicketStatus,
  TicketUrgency,
  UserInquiry,
  UserMembership,
  VendorRecord,
  WorkspacePayload,
} from './src/types/opsly.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const ATTACHMENTS_DIR = path.resolve(DATA_DIR, 'attachments');
const STORE_PATH = path.join(DATA_DIR, 'opslydesk-store.json');

interface StoredUserAccount {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  authProviders?: Array<'password' | 'github' | 'google'>;
  githubId?: string;
  googleId?: string;
  avatarUrl?: string;
  createdAt: string;
}

interface StoredSession {
  id: string;
  tokenHash: string;
  userId: string;
  activeOrgId: string;
  createdAt: string;
  expiresAt: string;
}

interface MultiTenantStore {
  defaultOrgId: string;
  demoWorkspaceClaimed: boolean;
  organizations: Record<string, WorkspacePayload>;
  attachmentOwners: Record<string, string>;
  users: StoredUserAccount[];
  sessions: StoredSession[];
}

function normalizeRoleId(raw: string | undefined): RoleId {
  return normalizeEnterpriseRole(raw);
}

function normalizeRoleDisplay(roleId: RoleId): string {
  return roleDisplayLabel(roleId);
}

function roleConsumesSeat(roleId: RoleId): boolean {
  const norm = normalizeEnterpriseRole(roleId);
  return norm !== 'employee' && norm !== 'auditor';
}

function normalizePermissionMatrix(raw?: Partial<PermissionMatrix>): PermissionMatrix {
  const defaults = buildEnterprisePermissionMatrix();
  if (!raw) return defaults;
  const out = buildEnterprisePermissionMatrix();
  const allRoles = Object.keys(defaults) as RoleId[];
  for (const roleKey of allRoles) {
    const rawRecord = raw as Record<string, Record<string, Record<PermissionAction, boolean>> | undefined>;
    const legacyFallback =
      roleKey === 'super_admin'
        ? rawRecord['admin']
        : roleKey === 'service_desk_agent'
          ? rawRecord['agent'] || rawRecord['engineer']
          : roleKey === 'employee'
            ? rawRecord['viewer']
            : undefined;
    const sourceRole = rawRecord[roleKey] || legacyFallback;
    if (sourceRole && typeof sourceRole === 'object') {
      for (const pageKey of Object.keys(defaults[roleKey]) as PageKey[]) {
        if (sourceRole[pageKey]) {
          out[roleKey][pageKey] = {...defaults[roleKey][pageKey], ...sourceRole[pageKey]};
        }
      }
    }
  }
  return out;
}

function normalizeOrgWorkspace(raw: Partial<WorkspacePayload>, fallback: WorkspacePayload): WorkspacePayload {
  const refs = createSeededReferenceData();
  const orgId = raw.organization?.id || fallback.organization.id;
  const orgName = raw.organization?.name || fallback.organization.name;

  const agents: Agent[] = (raw.agents?.length ? raw.agents : fallback.agents).map((a) => {
    const rId = normalizeRoleId(a.roleId);
    return {
      ...a,
      roleId: rId,
      role: normalizeRoleDisplay(rId),
      activeSeat: typeof a.activeSeat === 'boolean' ? a.activeSeat : roleConsumesSeat(rId),
    };
  });

  const tickets: Ticket[] = (raw.tickets ?? fallback.tickets).map((t) => ({
    ...t,
    ticketNumber: t.ticketNumber || t.id,
    category: t.category || 'General Support',
    team: t.team || t.queue || 'Core Triage',
    queue: t.queue || t.team || 'Core Triage',
    lifecycleStatus: t.lifecycleStatus || ticketStatusToLifecycle(t.status, t.assigneeId),
    impact: t.impact || (t.priority === 'critical' ? 'enterprise' : t.priority === 'high' ? 'department' : 'user'),
    urgency: t.urgency || t.priority,
    watchers: Array.isArray(t.watchers) ? t.watchers : [],
    attachments: Array.isArray(t.attachments) ? t.attachments : [],
    linkedIncidentIds: Array.isArray(t.linkedIncidentIds) ? t.linkedIncidentIds : [],
    history: Array.isArray(t.history) ? t.history : [],
    slaFlag: t.slaFlag || 'on_track',
    slaPausedMinutes: t.slaPausedMinutes || 0,
  }));

  const changes: ChangeRecord[] = (raw.changes ?? fallback.changes).map((c) => ({
    ...c,
    implementationPlan: c.implementationPlan || c.description || 'Standard implementation procedure.',
    rollbackPlan: c.rollbackPlan || 'Revert deployment and validate service health.',
    planLocked: typeof c.planLocked === 'boolean' ? c.planLocked : c.status !== 'pending_approval',
    affectedServices: Array.isArray(c.affectedServices) ? c.affectedServices : [],
    approvalStages:
      Array.isArray(c.approvalStages) && c.approvalStages.length > 0
        ? c.approvalStages
        : [
            {
              id: `stg-${c.id}-1`,
              stageName: 'Change Advisory Board (CAB)',
              roleRequired: 'Change Manager',
              status:
                c.status === 'approved' || c.status === 'scheduled' || c.status === 'implemented'
                  ? ('approved' as const)
                  : c.status === 'rejected'
                    ? ('rejected' as const)
                    : ('pending' as const),
              decidedBy: c.approverName,
            },
          ],
    linkedProblemIds: Array.isArray(c.linkedProblemIds) ? c.linkedProblemIds : [],
  }));

  const catalogItems: CatalogItem[] = (raw.catalogItems ?? fallback.catalogItems).map((item) => ({
    ...item,
    audienceRule: item.audienceRule || 'All Employees',
    approvalStages: Array.isArray(item.approvalStages) ? item.approvalStages : ['Line Manager'],
    fulfilmentTaskTemplates: Array.isArray(item.fulfilmentTaskTemplates)
      ? item.fulfilmentTaskTemplates
      : ['Provision requested resource', 'Confirm delivery with requester'],
    formFields: Array.isArray(item.formFields) ? item.formFields : [],
  }));

  const catalogRequests: CatalogRequest[] = (raw.catalogRequests ?? fallback.catalogRequests).map((r) => ({
    ...r,
    formResponses: r.formResponses || {},
    approvalStages: Array.isArray(r.approvalStages) ? r.approvalStages : [],
    fulfilmentTasks: Array.isArray(r.fulfilmentTasks) ? r.fulfilmentTasks : [],
  }));

  const articles: KnowledgeArticle[] = (raw.articles ?? fallback.articles).map((art) => ({
    ...art,
    status: art.status || 'approved',
    version: typeof art.version === 'number' ? art.version : 1,
    tags: Array.isArray(art.tags) ? art.tags : [art.category],
  }));

  const assets: AssetItem[] = (raw.assets ?? fallback.assets).map((asset) => ({
    ...asset,
    assetCode: asset.assetCode || asset.id,
    maintenanceLogs: Array.isArray(asset.maintenanceLogs) ? asset.maintenanceLogs : [],
    assignmentHistory: Array.isArray(asset.assignmentHistory) ? asset.assignmentHistory : [],
  }));

  return {
    organization: raw.organization ?? {
      id: orgId,
      name: orgName,
      slug: orgName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      planId: raw.subscription?.planId || 'growth',
      timezone: 'UTC',
      defaultLanguage: 'en',
      createdAt: fallback.organization.createdAt,
    },
    availableOrganizations: [],
    teams: Array.isArray(raw.teams) && raw.teams.length > 0 ? raw.teams : refs.teams,
    categories: Array.isArray(raw.categories) && raw.categories.length > 0 ? raw.categories : refs.categories,
    departments:
      Array.isArray(raw.departments) && raw.departments.length > 0
        ? raw.departments
        : fallback.departments || refs.departments,
    locations:
      Array.isArray(raw.locations) && raw.locations.length > 0
        ? raw.locations
        : fallback.locations || refs.locations,
    supportGroups: Array.isArray(raw.supportGroups) ? raw.supportGroups : fallback.supportGroups || [],
    vendors:
      Array.isArray(raw.vendors) && raw.vendors.length > 0
        ? raw.vendors
        : fallback.vendors || refs.vendors,
    businessCalendars:
      Array.isArray(raw.businessCalendars) && raw.businessCalendars.length > 0
        ? raw.businessCalendars
        : fallback.businessCalendars || refs.businessCalendars,
    slaEvents: Array.isArray(raw.slaEvents) ? raw.slaEvents : fallback.slaEvents || [],
    notifications: Array.isArray(raw.notifications) ? raw.notifications : fallback.notifications || [],
    aiLogs: Array.isArray(raw.aiLogs) ? raw.aiLogs : fallback.aiLogs || [],
    invitations: Array.isArray(raw.invitations) ? raw.invitations : fallback.invitations,
    agents,
    tickets,
    cannedResponses: raw.cannedResponses ?? fallback.cannedResponses,
    automationRules: Array.isArray(raw.automationRules) ? raw.automationRules : fallback.automationRules,
    chatThreads: raw.chatThreads ?? fallback.chatThreads,
    inquiries: raw.inquiries ?? fallback.inquiries,
    problems: raw.problems ?? fallback.problems,
    changes,
    catalogItems,
    catalogRequests,
    articles,
    assets,
    cmdbRelations: raw.cmdbRelations ?? fallback.cmdbRelations,
    slaPolicies: raw.slaPolicies ?? fallback.slaPolicies,
    permissionMatrix: normalizePermissionMatrix(raw.permissionMatrix),
    auditLog: raw.auditLog ?? fallback.auditLog,
    dailyStats: raw.dailyStats ?? fallback.dailyStats,
    plans: SUBSCRIPTION_PLANS,
    subscription: (() => {
      const legacy = raw.subscription as
        | (Partial<WorkspacePayload['subscription']> & {
            stripeCustomerId?: string;
            stripeMode?: 'live' | 'sandbox';
          })
        | undefined;
      if (!legacy) return fallback.subscription;
      return {
        planId: legacy.planId || fallback.subscription.planId,
        interval: legacy.interval === 'yearly' ? 'yearly' : 'monthly',
        status: legacy.status || fallback.subscription.status,
        currentPeriodEnd: legacy.currentPeriodEnd || fallback.subscription.currentPeriodEnd,
        whopCustomerId:
          legacy.whopCustomerId ||
          legacy.stripeCustomerId?.replace(/^cus_/, 'whop_') ||
          fallback.subscription.whopCustomerId,
        ...(legacy.whopMembershipId ? {whopMembershipId: legacy.whopMembershipId} : {}),
        whopMode: legacy.whopMode || legacy.stripeMode || fallback.subscription.whopMode,
        monthlyTicketsUsed:
          typeof legacy.monthlyTicketsUsed === 'number'
            ? legacy.monthlyTicketsUsed
            : fallback.subscription.monthlyTicketsUsed,
      };
    })(),
  };
}

function ensureStore(): MultiTenantStore {
  const defaultWs = createInitialWorkspace();
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, {recursive: true});
  if (!fs.existsSync(ATTACHMENTS_DIR)) fs.mkdirSync(ATTACHMENTS_DIR, {recursive: true});

  if (!fs.existsSync(STORE_PATH)) {
    const initial: MultiTenantStore = {
      defaultOrgId: defaultWs.organization.id,
      demoWorkspaceClaimed: false,
      organizations: {[defaultWs.organization.id]: defaultWs},
      attachmentOwners: {},
      users: [],
      sessions: [],
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }

  try {
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8')) as Record<string, unknown>;
    if (raw.organizations && typeof raw.organizations === 'object') {
      const multi = raw as unknown as Partial<MultiTenantStore>;
      const orgs: Record<string, WorkspacePayload> = {};
      for (const [id, orgPayload] of Object.entries(multi.organizations || {})) {
        orgs[id] = normalizeOrgWorkspace(orgPayload, defaultWs);
      }
      const defId =
        multi.defaultOrgId && orgs[multi.defaultOrgId] ? multi.defaultOrgId : Object.keys(orgs)[0];
      return {
        defaultOrgId: defId || defaultWs.organization.id,
        demoWorkspaceClaimed: Boolean(multi.demoWorkspaceClaimed),
        organizations: Object.keys(orgs).length > 0 ? orgs : {[defaultWs.organization.id]: defaultWs},
        attachmentOwners: multi.attachmentOwners || {},
        users: Array.isArray(multi.users) ? multi.users : [],
        sessions: Array.isArray(multi.sessions) ? multi.sessions : [],
      };
    }

    const migratedWs = normalizeOrgWorkspace(raw as Partial<WorkspacePayload>, defaultWs);
    const migratedStore: MultiTenantStore = {
      defaultOrgId: migratedWs.organization.id,
      demoWorkspaceClaimed: false,
      organizations: {[migratedWs.organization.id]: migratedWs},
      attachmentOwners: {},
      users: [],
      sessions: [],
    };
    for (const t of migratedWs.tickets) {
      for (const att of t.attachments) {
        migratedStore.attachmentOwners[att.id] = migratedWs.organization.id;
      }
    }
    fs.writeFileSync(STORE_PATH, JSON.stringify(migratedStore, null, 2), 'utf-8');
    return migratedStore;
  } catch {
    const fallback: MultiTenantStore = {
      defaultOrgId: defaultWs.organization.id,
      demoWorkspaceClaimed: false,
      organizations: {[defaultWs.organization.id]: defaultWs},
      attachmentOwners: {},
      users: [],
      sessions: [],
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(fallback, null, 2), 'utf-8');
    return fallback;
  }
}

let multiStore: MultiTenantStore = ensureStore();

function saveStore() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, {recursive: true});
  fs.writeFileSync(STORE_PATH, JSON.stringify(multiStore, null, 2), 'utf-8');
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  const expected = Buffer.from(hex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function pruneExpiredSessions() {
  const now = Date.now();
  multiStore.sessions = multiStore.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
}

function createSession(userId: string, activeOrgId: string): string {
  pruneExpiredSessions();
  const rawToken = `ses_${crypto.randomBytes(32).toString('hex')}`;
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 7 * 24 * 3600 * 1000);
  multiStore.sessions.push({
    id: `sid_${crypto.randomBytes(8).toString('hex')}`,
    tokenHash: hashSessionToken(rawToken),
    userId,
    activeOrgId,
    createdAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
  });
  saveStore();
  return rawToken;
}

function getSessionByRawToken(
  rawToken: string | undefined,
): {session: StoredSession; user: StoredUserAccount} | null {
  if (!rawToken) return null;
  const tokenHash = hashSessionToken(rawToken);
  const now = Date.now();
  const session = multiStore.sessions.find(
    (s) => s.tokenHash === tokenHash && new Date(s.expiresAt).getTime() > now,
  );
  if (!session) return null;
  const user = multiStore.users.find((u) => u.id === session.userId);
  if (!user) return null;
  return {session, user};
}

function extractBearerToken(req: express.Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return undefined;
}

function getUserMemberships(user: StoredUserAccount): UserMembership[] {
  const emailLower = user.email.toLowerCase();
  const list: UserMembership[] = [];
  for (const orgWs of Object.values(multiStore.organizations)) {
    const member = orgWs.agents.find((a) => a.email.toLowerCase() === emailLower);
    if (member) {
      list.push({
        orgId: orgWs.organization.id,
        orgName: orgWs.organization.name,
        orgSlug: orgWs.organization.slug,
        agentId: member.id,
        roleId: member.roleId,
        role: member.role,
        team: member.team,
      });
    }
  }
  return list;
}

function serializeAuthUser(user: StoredUserAccount): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    memberships: getUserMemberships(user),
  };
}

interface AuthRequestContext {
  user: StoredUserAccount;
  session: StoredSession;
  ws: WorkspacePayload;
  membership: UserMembership;
}

function getOrgWorkspace(req: express.Request, res: express.Response): WorkspacePayload | null {
  const rawToken = extractBearerToken(req);
  const auth = getSessionByRawToken(rawToken);
  if (!auth) {
    res.status(401).json({error: 'Authentication required. Please sign in.'});
    return null;
  }

  const memberships = getUserMemberships(auth.user);
  const requestedOrg = String(
    req.headers['x-opsly-org'] || req.query.org || auth.session.activeOrgId || memberships[0]?.orgId || '',
  );
  const ws = multiStore.organizations[requestedOrg];
  if (!ws) {
    res.status(404).json({error: `Organization workspace "${requestedOrg}" not found.`});
    return null;
  }

  const membership = memberships.find((m) => m.orgId === ws.organization.id);
  if (!membership) {
    res.status(403).json({error: 'You do not have access to this organization workspace.'});
    return null;
  }

  (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth = {
    user: auth.user,
    session: auth.session,
    ws,
    membership,
  };
  return ws;
}

function serializeOrgWorkspace(
  ws: WorkspacePayload,
  user?: StoredUserAccount,
  membership?: UserMembership,
): WorkspacePayload {
  refreshAllStoredSlaFlags(ws);
  const resolvedMembership =
    membership ||
    (user ? getUserMemberships(user).find((m) => m.orgId === ws.organization.id) : undefined);
  const role = normalizeEnterpriseRole(resolvedMembership?.roleId);
  const userEmailLower = user?.email.toLowerCase() || '';

  const availableOrganizations = user
    ? getUserMemberships(user).map((m) => ({
        id: m.orgId,
        name: m.orgName,
        slug: m.orgSlug,
      }))
    : [
        {
          id: ws.organization.id,
          name: ws.organization.name,
          slug: ws.organization.slug,
        },
      ];

  const scopedTickets =
    user && role === 'employee'
      ? ws.tickets.filter((t) =>
          canAccessTicket(role, user.email, resolvedMembership?.agentId, resolvedMembership?.team, t),
        )
      : ws.tickets;

  const scopedAssets =
    user && role === 'employee'
      ? ws.assets.filter((a) => canAccessAsset(role, user.email, user.name, a))
      : ws.assets;

  const scopedCatalogRequests =
    user && role === 'employee'
      ? ws.catalogRequests.filter((r) => canAccessCatalogRequest(role, user.email, r))
      : ws.catalogRequests;

  const scopedArticles =
    role === 'employee'
      ? ws.articles.filter((a) => (a.status || 'approved') === 'approved')
      : ws.articles;

  const isPrivilegedAdmin = role === 'super_admin' || role === 'itsm_admin' || role === 'auditor';
  const scopedNotifications = (ws.notifications || []).filter((n) => {
    if (isPrivilegedAdmin) return true;
    return !n.recipientEmail || n.recipientEmail.toLowerCase() === userEmailLower;
  });

  return {
    ...ws,
    tickets: scopedTickets,
    assets: scopedAssets,
    catalogRequests: scopedCatalogRequests,
    articles: scopedArticles,
    notifications: scopedNotifications,
    auditLog: role === 'employee' ? [] : ws.auditLog,
    aiLogs: role === 'employee' ? [] : ws.aiLogs || [],
    availableOrganizations,
    subscription: {
      ...ws.subscription,
      whopMode: process.env.WHOP_API_KEY ? 'live' : 'sandbox',
    },
  };
}

function nextPrefixedId(prefix: string, items: Array<{id: string}>, floor: number): string {
  const regex = new RegExp(`${prefix}-(\\d+)`);
  const maxNum = items.reduce((max, item) => {
    const m = item.id.match(regex);
    return m ? Math.max(max, Number(m[1])) : max;
  }, floor);
  return `${prefix}-${maxNum + 1}`;
}

function computeSlaDueAt(ws: WorkspacePayload, priority: TicketPriority): string {
  return computeTicketDeadlines(ws, priority).resolutionDueAt;
}

function computeStoredSlaFlag(ws: WorkspacePayload, ticket: Ticket): SlaState {
  return evaluateTicketSlaState(ws, ticket);
}

function refreshAllStoredSlaFlags(ws: WorkspacePayload) {
  for (const t of ws.tickets) {
    t.slaFlag = evaluateTicketSlaState(ws, t);
  }
}

function pushNotification(
  ws: WorkspacePayload,
  params: Omit<NotificationItem, 'id' | 'read' | 'createdAt' | 'channels'> & {
    channels?: NotificationItem['channels'];
  },
) {
  if (!ws.notifications) ws.notifications = [];
  ws.notifications.unshift({
    id: `NTF-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
    recipientEmail: params.recipientEmail,
    type: params.type,
    title: params.title,
    message: params.message,
    entityModule: params.entityModule,
    entityId: params.entityId,
    read: false,
    createdAt: new Date().toISOString(),
    channels: params.channels || ['in_app', 'email'],
  });
  if (ws.notifications.length > 250) {
    ws.notifications = ws.notifications.slice(0, 250);
  }
}

function appendTicketHistory(
  ticket: Ticket,
  actorName: string,
  field: string,
  oldValue?: string,
  newValue?: string,
  note?: string,
) {
  if (!ticket.history) ticket.history = [];
  ticket.history.unshift({
    id: `TH-${Date.now()}-${Math.floor(Math.random() * 9999)}`,
    timestamp: new Date().toISOString(),
    actorName,
    field,
    oldValue,
    newValue,
    note,
  });
}

function appendAudit(
  ws: WorkspacePayload,
  params: {
    actorName?: string;
    actorRole?: string;
    module: string;
    entityId: string;
    action: string;
    summary: string;
    beforeValue?: string;
    afterValue?: string;
  },
): AuditEntry {
  const entry: AuditEntry = {
    id: nextPrefixedId('AUD', ws.auditLog, 9000),
    timestamp: new Date().toISOString(),
    actorName: params.actorName || ws.agents[0]?.name || 'Admin',
    actorRole: params.actorRole || 'Super Administrator',
    module: params.module,
    entityId: params.entityId,
    action: params.action,
    summary: params.summary,
    beforeValue: params.beforeValue,
    afterValue: params.afterValue,
  };
  ws.auditLog.unshift(entry);
  if (ws.auditLog.length > 400) {
    ws.auditLog = ws.auditLog.slice(0, 400);
  }
  return entry;
}

function getRequestRole(req: express.Request): RoleId {
  const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth;
  return ctx?.membership.roleId || 'employee';
}

function checkPermission(
  ws: WorkspacePayload,
  req: express.Request,
  res: express.Response,
  page: PageKey,
  action: PermissionAction,
): boolean {
  const roleId = normalizeEnterpriseRole(getRequestRole(req));
  const allowed = ws.permissionMatrix?.[roleId]?.[page]?.[action] ?? false;
  if (!allowed) {
    res.status(403).json({
      error: `Role '${roleId}' does not have '${action}' permission for '${page}' in ${ws.organization.name}.`,
    });
    return false;
  }
  return true;
}

function checkTicketResourceAccess(
  req: express.Request,
  res: express.Response,
  ticket: Ticket,
): boolean {
  const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth;
  if (!ctx) {
    res.status(401).json({error: 'Authentication required.'});
    return false;
  }
  if (
    !canAccessTicket(
      ctx.membership.roleId,
      ctx.user.email,
      ctx.membership.agentId,
      ctx.membership.team,
      ticket,
    )
  ) {
    res.status(403).json({error: 'You are not authorized to access this ticket.'});
    return false;
  }
  return true;
}

function getActivePlan(ws: WorkspacePayload) {
  return ws.plans.find((p) => p.id === ws.subscription.planId) || ws.plans[1];
}

function enforceTicketAllowance(ws: WorkspacePayload, res: express.Response): boolean {
  const plan = getActivePlan(ws);
  if (ws.subscription.monthlyTicketsUsed >= plan.maxMonthlyTickets) {
    res.status(402).json({
      error: `Monthly ticket allowance reached (${ws.subscription.monthlyTicketsUsed}/${plan.maxMonthlyTickets} on ${plan.name}). Upgrade your plan in Subscription & Billing.`,
    });
    return false;
  }
  return true;
}

function enforceSeatAllowance(ws: WorkspacePayload, res: express.Response): boolean {
  const plan = getActivePlan(ws);
  const currentActive = ws.agents.filter((a) => a.activeSeat).length;
  if (currentActive >= plan.maxActiveAgents) {
    res.status(402).json({
      error: `Active agent seat limit reached (${currentActive}/${plan.maxActiveAgents} on ${plan.name}). Upgrade your plan to activate more seats.`,
    });
    return false;
  }
  return true;
}

function sanitizeFileName(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100) || 'attachment.bin';
}

async function startServer() {
  const app = express();
  app.use(
    express.json({
      limit: '6mb',
      verify: (req, _res, buf) => {
        (req as express.Request & {rawBody?: string}).rawBody = buf.toString('utf8');
      },
    }),
  );

  const server = http.createServer(app);
  const wss = new WebSocketServer({server, path: '/ws'});

  const wsClients = new Map<WebSocket, string>();

  function broadcastEvent(orgId: string, payload: Record<string, unknown>) {
    const serialized = JSON.stringify({...payload, orgId});
    for (const [client, userId] of wsClients.entries()) {
      if (client.readyState !== WebSocket.OPEN) continue;
      const user = multiStore.users.find((u) => u.id === userId);
      if (!user) continue;
      const isMember = getUserMemberships(user).some((m) => m.orgId === orgId);
      if (isMember) {
        client.send(serialized);
      }
    }
  }

  wss.on('connection', (ws, req) => {
    const parsed = new URL(req.url || '/ws', 'http://localhost');
    const token = parsed.searchParams.get('token') || undefined;
    const auth = getSessionByRawToken(token);
    if (!auth) {
      ws.send(JSON.stringify({type: 'ws:unauthorized'}));
      ws.close(4401, 'Unauthorized');
      return;
    }
    wsClients.set(ws, auth.user.id);
    ws.on('close', () => {
      wsClients.delete(ws);
    });
    ws.send(JSON.stringify({type: 'ws:connected'}));
  });

  type OAuthProvider = 'github' | 'google';
  type OAuthAuthMode = 'login' | 'register' | 'invite' | 'claim_demo';

  interface PendingOAuthState {
    provider: OAuthProvider;
    mode: OAuthAuthMode;
    orgName?: string;
    planId?: PlanTierId;
    inviteToken?: string;
    redirectUri: string;
    origin: string;
    expiresAt: number;
  }

  interface PendingOAuthExchange {
    provider: OAuthProvider;
    token: string;
    user: AuthUser;
    workspace: WorkspacePayload;
    expiresAt: number;
  }

  const pendingOAuthStates = new Map<string, PendingOAuthState>();
  const pendingOAuthExchanges = new Map<string, PendingOAuthExchange>();

  function pruneOAuthMaps() {
    const now = Date.now();
    for (const [k, v] of pendingOAuthStates.entries()) {
      if (v.expiresAt <= now) pendingOAuthStates.delete(k);
    }
    for (const [k, v] of pendingOAuthExchanges.entries()) {
      if (v.expiresAt <= now) pendingOAuthExchanges.delete(k);
    }
  }

  function resolveAllowedOrigin(candidate?: string): string {
    const fallbackAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    const allowedFallback =
      fallbackAppUrl && /^https?:\/\//i.test(fallbackAppUrl)
        ? new URL(fallbackAppUrl).origin
        : 'http://localhost:3000';

    if (!candidate || typeof candidate !== 'string') {
      return allowedFallback;
    }
    try {
      const parsed = new URL(candidate.trim());
      if (
        parsed.origin === allowedFallback ||
        (parsed.protocol === 'https:' && parsed.hostname.endsWith('.run.app')) ||
        (parsed.protocol === 'http:' &&
          (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'))
      ) {
        return parsed.origin;
      }
    } catch {
      // fall back to configured APP_URL
    }
    return allowedFallback;
  }

  function getOAuthCredentials(provider: OAuthProvider): {
    clientId: string;
    clientSecret: string;
    configured: boolean;
  } {
    if (provider === 'github') {
      const clientId = (process.env.GITHUB_CLIENT_ID || '').trim();
      const clientSecret = (process.env.GITHUB_CLIENT_SECRET || '').trim();
      return {clientId, clientSecret, configured: Boolean(clientId && clientSecret)};
    }
    const clientId = (process.env.GOOGLE_CLIENT_ID || '').trim();
    const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || '').trim();
    return {clientId, clientSecret, configured: Boolean(clientId && clientSecret)};
  }

  function escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderOAuthCallbackPage(
    targetOrigin: string,
    payload: Record<string, unknown>,
    statusHeading: string,
    statusBody: string,
  ): string {
    const safeJsonPayload = JSON.stringify(payload).replace(/</g, '\\u003c');
    const safeTargetOrigin = JSON.stringify(targetOrigin).replace(/</g, '\\u003c');
    const safeReturnUrl = JSON.stringify(`${targetOrigin}/auth/login`).replace(/</g, '\\u003c');
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>OpslyDesk Authentication</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #0B1120; color: #F8FAFC; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
      .card { max-width: 420px; width: 100%; background: #111827; border: 1px solid #1E293B; border-radius: 12px; padding: 24px; text-align: center; }
      h1 { font-size: 16px; margin: 0 0 8px; }
      p { font-size: 13px; color: #94A3B8; line-height: 1.5; margin: 0 0 16px; }
      a { display: inline-block; padding: 8px 14px; background: #1D4ED8; color: #FFFFFF; text-decoration: none; border-radius: 6px; font-size: 12px; font-weight: 600; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>${escapeHtml(statusHeading)}</h1>
      <p>${escapeHtml(statusBody)}</p>
      <a href="${escapeHtml(`${targetOrigin}/auth/login`)}">Return to OpslyDesk</a>
    </div>
    <script>
      (function () {
        var payload = ${safeJsonPayload};
        var targetOrigin = ${safeTargetOrigin};
        if (window.opener && !window.opener.closed) {
          try {
            window.opener.postMessage(payload, targetOrigin);
          } catch (err) {
            window.opener.postMessage(payload, '*');
          }
          window.close();
        } else {
          setTimeout(function () {
            window.location.href = ${safeReturnUrl};
          }, 1200);
        }
      })();
    </script>
  </body>
</html>`;
  }

  // --- HEALTH, AUTHENTICATION & PUBLIC LANDING ROUTES ---
  app.get(['/healthz', '/api/health'], (_req, res) => {
    res.json({
      ok: true,
      runtime: 'node-express',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/public/plans', (_req, res) => {
    res.json({plans: SUBSCRIPTION_PLANS});
  });

  app.get('/api/auth/status', (req, res) => {
    const auth = getSessionByRawToken(extractBearerToken(req));
    const defaultOrg = multiStore.organizations[multiStore.defaultOrgId];
    res.json({
      authenticated: Boolean(auth),
      user: auth ? serializeAuthUser(auth.user) : null,
      demoWorkspaceClaimed: multiStore.demoWorkspaceClaimed,
      demoOrgName: defaultOrg?.organization.name || 'Northstar Internal IT',
      oauthProviders: {
        github: {configured: getOAuthCredentials('github').configured},
        google: {configured: getOAuthCredentials('google').configured},
      },
    });
  });

  app.post('/api/auth/oauth/:provider/url', (req, res) => {
    const rawProvider = String(req.params.provider || '').toLowerCase();
    if (rawProvider !== 'github' && rawProvider !== 'google') {
      res.status(400).json({error: 'Unsupported OAuth provider.'});
      return;
    }
    const provider: OAuthProvider = rawProvider;
    const body = (req.body || {}) as {
      mode?: OAuthAuthMode;
      orgName?: string;
      planId?: PlanTierId;
      inviteToken?: string;
      origin?: string;
    };

    const origin = resolveAllowedOrigin(body.origin);
    const redirectUri = `${origin}/auth/callback/${provider}`;
    const creds = getOAuthCredentials(provider);

    if (!creds.configured) {
      const envHint =
        provider === 'github'
          ? 'GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET'
          : 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET';
      res.status(503).json({
        error: `${provider === 'github' ? 'GitHub' : 'Google'} sign-in is not configured yet. Set ${envHint} in Settings -> Secrets and register the callback URL below.`,
        missingCredentials: true,
        provider,
        callbackUrl: redirectUri,
      });
      return;
    }

    pruneOAuthMaps();
    const validMode: OAuthAuthMode =
      body.mode === 'register' || body.mode === 'invite' || body.mode === 'claim_demo'
        ? body.mode
        : 'login';
    const validPlan: PlanTierId =
      body.planId === 'starter' || body.planId === 'enterprise' ? body.planId : 'growth';
    const state = crypto.randomBytes(24).toString('hex');

    pendingOAuthStates.set(state, {
      provider,
      mode: validMode,
      orgName: typeof body.orgName === 'string' ? body.orgName.trim().slice(0, 120) : undefined,
      planId: validPlan,
      inviteToken:
        typeof body.inviteToken === 'string' ? body.inviteToken.trim().slice(0, 160) : undefined,
      redirectUri,
      origin,
      expiresAt: Date.now() + 10 * 60 * 1000,
    });

    if (provider === 'github') {
      const params = new URLSearchParams({
        client_id: creds.clientId,
        redirect_uri: redirectUri,
        scope: 'read:user user:email',
        state,
        allow_signup: 'true',
      });
      res.json({
        url: `https://github.com/login/oauth/authorize?${params.toString()}`,
        redirectUri,
      });
      return;
    }

    const params = new URLSearchParams({
      client_id: creds.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
      access_type: 'online',
    });
    res.json({
      url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
      redirectUri,
    });
  });

  app.get(['/auth/callback/:provider', '/auth/callback/:provider/'], async (req, res) => {
    const rawProvider = String(req.params.provider || '').toLowerCase();
    const fallbackOrigin = resolveAllowedOrigin();

    if (rawProvider !== 'github' && rawProvider !== 'google') {
      res
        .status(400)
        .send(
          renderOAuthCallbackPage(
            fallbackOrigin,
            {type: 'OAUTH_AUTH_ERROR', error: 'Unsupported OAuth provider.'},
            'Unsupported Provider',
            'The requested authentication provider is not supported.',
          ),
        );
      return;
    }
    const provider: OAuthProvider = rawProvider;
    const providerLabel = provider === 'github' ? 'GitHub' : 'Google';

    pruneOAuthMaps();
    const state = typeof req.query.state === 'string' ? req.query.state : '';
    const pendingState = state ? pendingOAuthStates.get(state) : undefined;
    if (state) pendingOAuthStates.delete(state);

    const targetOrigin = pendingState?.origin || fallbackOrigin;

    if (req.query.error) {
      const msg =
        typeof req.query.error_description === 'string'
          ? req.query.error_description
          : `${providerLabel} authentication was cancelled.`;
      res.send(
        renderOAuthCallbackPage(
          targetOrigin,
          {type: 'OAUTH_AUTH_ERROR', provider, error: msg},
          `${providerLabel} Sign-In Cancelled`,
          msg,
        ),
      );
      return;
    }

    if (!pendingState || pendingState.provider !== provider || pendingState.expiresAt <= Date.now()) {
      const msg = 'Authentication state expired or invalid. Please try signing in again.';
      res
        .status(400)
        .send(
          renderOAuthCallbackPage(
            targetOrigin,
            {type: 'OAUTH_AUTH_ERROR', provider, error: msg},
            'Session Verification Failed',
            msg,
          ),
        );
      return;
    }

    const code = typeof req.query.code === 'string' ? req.query.code : '';
    if (!code) {
      const msg = `Missing authorization code from ${providerLabel}.`;
      res
        .status(400)
        .send(
          renderOAuthCallbackPage(
            targetOrigin,
            {type: 'OAUTH_AUTH_ERROR', provider, error: msg},
            'Authorization Failed',
            msg,
          ),
        );
      return;
    }

    const creds = getOAuthCredentials(provider);
    if (!creds.configured) {
      const msg = `${providerLabel} OAuth credentials are not configured on the server.`;
      res
        .status(503)
        .send(
          renderOAuthCallbackPage(
            targetOrigin,
            {type: 'OAUTH_AUTH_ERROR', provider, error: msg},
            'Configuration Missing',
            msg,
          ),
        );
      return;
    }

    try {
      let providerUserId = '';
      let displayName = '';
      let verifiedEmail = '';
      let avatarUrl: string | undefined;

      if (provider === 'github') {
        const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            client_id: creds.clientId,
            client_secret: creds.clientSecret,
            code,
            redirect_uri: pendingState.redirectUri,
          }),
        });
        const tokenData = (await tokenRes.json().catch(() => ({}))) as {
          access_token?: string;
          error?: string;
          error_description?: string;
        };
        if (!tokenRes.ok || !tokenData.access_token) {
          throw new Error(tokenData.error_description || 'GitHub code exchange failed.');
        }

        const ghHeaders = {
          Authorization: `Bearer ${tokenData.access_token}`,
          Accept: 'application/vnd.github+json',
          'User-Agent': 'OpslyDesk-OAuth',
        };
        const [profileRes, emailsRes] = await Promise.all([
          fetch('https://api.github.com/user', {headers: ghHeaders}),
          fetch('https://api.github.com/user/emails', {headers: ghHeaders}),
        ]);
        if (!profileRes.ok) {
          throw new Error('Unable to load GitHub user profile.');
        }
        const profile = (await profileRes.json()) as {
          id?: number | string;
          login?: string;
          name?: string | null;
          avatar_url?: string | null;
          email?: string | null;
        };
        const emails = emailsRes.ok
          ? ((await emailsRes.json().catch(() => [])) as Array<{
              email: string;
              primary: boolean;
              verified: boolean;
            }>)
          : [];
        const primaryVerified =
          emails.find((e) => e.primary && e.verified)?.email ||
          emails.find((e) => e.verified)?.email ||
          '';

        verifiedEmail = primaryVerified.trim().toLowerCase();
        if (!verifiedEmail) {
          throw new Error(
            'No verified email address was returned by GitHub. Verify a primary email on your GitHub account.',
          );
        }
        providerUserId = String(profile.id || '');
        displayName = (profile.name || profile.login || verifiedEmail.split('@')[0]).trim();
        avatarUrl = profile.avatar_url || undefined;
      } else {
        const tokenBody = new URLSearchParams({
          code,
          client_id: creds.clientId,
          client_secret: creds.clientSecret,
          redirect_uri: pendingState.redirectUri,
          grant_type: 'authorization_code',
        });
        const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: {'Content-Type': 'application/x-www-form-urlencoded'},
          body: tokenBody.toString(),
        });
        const tokenData = (await tokenRes.json().catch(() => ({}))) as {
          access_token?: string;
          error_description?: string;
        };
        if (!tokenRes.ok || !tokenData.access_token) {
          throw new Error(tokenData.error_description || 'Google code exchange failed.');
        }

        const userInfoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
          headers: {Authorization: `Bearer ${tokenData.access_token}`},
        });
        if (!userInfoRes.ok) {
          throw new Error('Unable to load verified Google profile.');
        }
        const info = (await userInfoRes.json()) as {
          sub?: string;
          email?: string;
          email_verified?: boolean;
          name?: string;
          picture?: string;
        };
        if (!info.email || !info.email_verified) {
          throw new Error('Google account email must be verified before signing in.');
        }
        verifiedEmail = info.email.trim().toLowerCase();
        providerUserId = String(info.sub || '');
        displayName = (info.name || verifiedEmail.split('@')[0]).trim();
        avatarUrl = info.picture || undefined;
      }

      if (!providerUserId) {
        throw new Error(`Missing account identifier from ${providerLabel}.`);
      }

      let user =
        multiStore.users.find((u) =>
          provider === 'github' ? u.githubId === providerUserId : u.googleId === providerUserId,
        ) || multiStore.users.find((u) => u.email.toLowerCase() === verifiedEmail);

      const ensureProviderLinked = (targetUser: StoredUserAccount) => {
        const providers = new Set<'password' | 'github' | 'google'>(targetUser.authProviders || []);
        if (targetUser.passwordHash.startsWith('scrypt:')) providers.add('password');
        providers.add(provider);
        targetUser.authProviders = Array.from(providers);
        if (provider === 'github') targetUser.githubId = providerUserId;
        if (provider === 'google') targetUser.googleId = providerUserId;
        if (avatarUrl && !targetUser.avatarUrl) targetUser.avatarUrl = avatarUrl;
      };

      let targetWs: WorkspacePayload | null = null;

      if (pendingState.mode === 'invite' && pendingState.inviteToken) {
        let matchedOrg: WorkspacePayload | null = null;
        let matchedInv: OrganizationInvitation | null = null;
        for (const orgWs of Object.values(multiStore.organizations)) {
          const inv = orgWs.invitations.find((i) => i.token === pendingState.inviteToken);
          if (inv) {
            matchedOrg = orgWs;
            matchedInv = inv;
            break;
          }
        }
        if (!matchedOrg || !matchedInv) {
          throw new Error('Invitation link not found or expired.');
        }
        if (matchedInv.acceptedAt) {
          throw new Error('This invitation link has already been accepted.');
        }
        const alreadyMember = matchedOrg.agents.some(
          (a) => a.email.toLowerCase() === verifiedEmail,
        );
        const normalizedInvRole = normalizeRoleId(matchedInv.roleId);
        if (!alreadyMember) {
          const consumesSeat = roleConsumesSeat(normalizedInvRole);
          if (consumesSeat) {
            const seatPlan =
              SUBSCRIPTION_PLANS.find((p) => p.id === matchedOrg!.subscription.planId) ||
              SUBSCRIPTION_PLANS[1];
            const activeCount = matchedOrg.agents.filter((a) => a.activeSeat).length;
            if (activeCount >= seatPlan.maxActiveAgents) {
              throw new Error(
                `Active agent seat limit reached (${activeCount}/${seatPlan.maxActiveAgents} on ${seatPlan.name}).`,
              );
            }
          }
        }

        if (!user) {
          user = {
            id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            name: displayName,
            email: verifiedEmail,
            passwordHash: 'oauth:external',
            authProviders: [provider],
            avatarUrl,
            createdAt: new Date().toISOString(),
          };
          multiStore.users.push(user);
        }
        ensureProviderLinked(user);

        if (!alreadyMember) {
          const consumesSeat = roleConsumesSeat(normalizedInvRole);
          const member: Agent = {
            id: `ag-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            name: displayName,
            role: normalizeRoleDisplay(normalizedInvRole),
            roleId: normalizedInvRole,
            email: verifiedEmail,
            team: matchedInv.team,
            avatar: avatarUrl || '/src/assets/images/avatar_priya_patel_1796453542116.jpg',
            activeSeat: consumesSeat,
          };
          matchedOrg.agents.push(member);
          matchedInv.acceptedBy = member.name;
          matchedInv.acceptedAt = new Date().toISOString();
          appendAudit(matchedOrg, {
            actorName: member.name,
            actorRole: member.role,
            module: 'Team & Org',
            entityId: member.id,
            action: 'INVITE_ACCEPTED',
            summary: `${member.name} joined ${matchedOrg.organization.name} via ${providerLabel} SSO (${matchedInv.id})`,
          });
          broadcastEvent(matchedOrg.organization.id, {type: 'workspace:updated', module: 'team'});
        }
        targetWs = matchedOrg;
      } else if (pendingState.mode === 'claim_demo') {
        if (multiStore.demoWorkspaceClaimed) {
          throw new Error(
            'The seeded workspace has already been claimed. Sign in or create a new workspace.',
          );
        }
        const demoWs = multiStore.organizations[multiStore.defaultOrgId];
        if (!demoWs) {
          throw new Error('Seeded demo workspace not found.');
        }
        if (!user) {
          user = {
            id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            name: displayName,
            email: verifiedEmail,
            passwordHash: 'oauth:external',
            authProviders: [provider],
            avatarUrl,
            createdAt: new Date().toISOString(),
          };
          multiStore.users.push(user);
        }
        ensureProviderLinked(user);

        const adminMember =
          demoWs.agents.find((a) => normalizeEnterpriseRole(a.roleId) === 'super_admin') || demoWs.agents[0];
        if (adminMember) {
          adminMember.name = displayName;
          adminMember.email = verifiedEmail;
          if (avatarUrl) adminMember.avatar = avatarUrl;
        }
        multiStore.demoWorkspaceClaimed = true;
        appendAudit(demoWs, {
          actorName: displayName,
          actorRole: 'Super Administrator',
          module: 'Security',
          entityId: demoWs.organization.id,
          action: 'ADMIN_CLAIMED',
          summary: `${displayName} claimed primary Admin access for ${demoWs.organization.name} via ${providerLabel}`,
        });
        targetWs = demoWs;
      } else {
        // login or register mode
        const memberships = user ? getUserMemberships(user) : [];
        if (user && memberships.length > 0 && pendingState.mode !== 'register') {
          ensureProviderLinked(user);
          targetWs = multiStore.organizations[memberships[0].orgId];
          const memberRecord = targetWs.agents.find(
            (a) => a.email.toLowerCase() === user!.email.toLowerCase(),
          );
          if (memberRecord && avatarUrl && memberRecord.avatar.startsWith('/src/assets/')) {
            memberRecord.avatar = avatarUrl;
          }
          appendAudit(targetWs, {
            actorName: user.name,
            actorRole: memberships[0].role,
            module: 'Security',
            entityId: user.id,
            action: 'OAUTH_SIGN_IN',
            summary: `${user.name} signed in via ${providerLabel} SSO`,
          });
        } else {
          if (!user) {
            user = {
              id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
              name: displayName,
              email: verifiedEmail,
              passwordHash: 'oauth:external',
              authProviders: [provider],
              avatarUrl,
              createdAt: new Date().toISOString(),
            };
            multiStore.users.push(user);
          } else {
            ensureProviderLinked(user);
          }

          const firstName = displayName.split(/\s+/)[0] || 'Operations';
          const orgName = pendingState.orgName?.trim() || `${firstName}'s Workspace`;
          const baseSlug =
            orgName
              .toLowerCase()
              .replace(/[^a-z0-9]+/g, '-')
              .replace(/^-|-$/g, '') || 'org';
          const orgId = `org-${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;
          const validPlan: PlanTierId = pendingState.planId || 'growth';
          const newWs = createFreshOrganizationWorkspace({
            orgId,
            orgName,
            slug: baseSlug,
            planId: validPlan,
            founderName: user.name,
            founderEmail: user.email,
          });
          if (avatarUrl && newWs.agents[0]) {
            newWs.agents[0].avatar = avatarUrl;
          }
          appendAudit(newWs, {
            actorName: user.name,
            actorRole: 'Admin',
            module: 'Security',
            entityId: orgId,
            action: 'OAUTH_WORKSPACE_PROVISIONED',
            summary: `${user.name} provisioned ${orgName} via ${providerLabel} SSO`,
          });
          multiStore.organizations[orgId] = newWs;
          targetWs = newWs;
        }
      }

      saveStore();
      const sessionToken = createSession(user.id, targetWs.organization.id);
      const exchangeCode = crypto.randomBytes(24).toString('hex');
      pendingOAuthExchanges.set(exchangeCode, {
        provider,
        token: sessionToken,
        user: serializeAuthUser(user),
        workspace: serializeOrgWorkspace(targetWs, user),
        expiresAt: Date.now() + 60 * 1000,
      });

      res.send(
        renderOAuthCallbackPage(
          targetOrigin,
          {type: 'OAUTH_AUTH_SUCCESS', provider, exchangeCode},
          `${providerLabel} Sign-In Verified`,
          'Completing sign-in and returning to OpslyDesk...',
        ),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : `${providerLabel} authentication failed.`;
      res
        .status(400)
        .send(
          renderOAuthCallbackPage(
            targetOrigin,
            {type: 'OAUTH_AUTH_ERROR', provider, error: msg},
            `${providerLabel} Sign-In Failed`,
            msg,
          ),
        );
    }
  });

  app.post('/api/auth/oauth/exchange', (req, res) => {
    pruneOAuthMaps();
    const exchangeCode = typeof req.body?.exchangeCode === 'string' ? req.body.exchangeCode.trim() : '';
    if (!exchangeCode) {
      res.status(400).json({error: 'Missing OAuth exchange code.'});
      return;
    }
    const entry = pendingOAuthExchanges.get(exchangeCode);
    if (!entry || entry.expiresAt <= Date.now()) {
      pendingOAuthExchanges.delete(exchangeCode);
      res.status(401).json({error: 'OAuth handoff code expired. Please sign in again.'});
      return;
    }
    pendingOAuthExchanges.delete(exchangeCode);
    res.json({
      provider: entry.provider,
      token: entry.token,
      user: entry.user,
      workspace: entry.workspace,
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const {name, email, password, orgName, planId} = req.body as {
      name?: string;
      email?: string;
      password?: string;
      orgName?: string;
      planId?: PlanTierId;
    };

    const cleanEmail = email?.trim().toLowerCase() || '';
    if (!name?.trim() || !cleanEmail || !cleanEmail.includes('@') || !orgName?.trim()) {
      res.status(400).json({error: 'Full name, valid work email, and organization name are required.'});
      return;
    }
    if (!password || password.length < 8) {
      res.status(400).json({error: 'Password must be at least 8 characters.'});
      return;
    }
    if (multiStore.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({error: 'An account with this email already exists. Sign in instead.'});
      return;
    }

    const baseSlug =
      orgName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'org';
    const orgId = `org-${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;
    const validPlan: PlanTierId =
      planId === 'starter' || planId === 'enterprise' ? planId : 'growth';

    const user: StoredUserAccount = {
      id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name: name.trim(),
      email: cleanEmail,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    multiStore.users.push(user);

    const newWs = createFreshOrganizationWorkspace({
      orgId,
      orgName: orgName.trim(),
      slug: baseSlug,
      planId: validPlan,
      founderName: user.name,
      founderEmail: user.email,
    });
    multiStore.organizations[orgId] = newWs;
    saveStore();

    const token = createSession(user.id, orgId);
    res.status(201).json({
      token,
      user: serializeAuthUser(user),
      workspace: serializeOrgWorkspace(newWs, user),
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const {email, password} = req.body as {email?: string; password?: string};
    const cleanEmail = email?.trim().toLowerCase() || '';
    if (!cleanEmail || !password) {
      res.status(400).json({error: 'Email and password are required.'});
      return;
    }

    const user = multiStore.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      res.status(401).json({error: 'Invalid email or password.'});
      return;
    }

    const memberships = getUserMemberships(user);
    if (memberships.length === 0) {
      res.status(403).json({error: 'No organization workspace membership found for this account.'});
      return;
    }

    const primaryOrg = multiStore.organizations[memberships[0].orgId];
    const token = createSession(user.id, primaryOrg.organization.id);
    res.json({
      token,
      user: serializeAuthUser(user),
      workspace: serializeOrgWorkspace(primaryOrg, user),
    });
  });

  app.post('/api/auth/firebase', async (req, res) => {
    const body = (req.body || {}) as {
      idToken?: string;
      mode?: 'login' | 'register' | 'invite' | 'claim_demo';
      orgName?: string;
      planId?: PlanTierId;
      inviteToken?: string;
      name?: string;
    };
    const idToken = typeof body.idToken === 'string' ? body.idToken.trim() : '';
    if (!idToken) {
      res.status(400).json({error: 'Firebase ID token is required.'});
      return;
    }

    try {
      const {getAdminAuth} = await import('./src/lib/firebaseAdmin.ts');
      const decoded = await getAdminAuth().verifyIdToken(idToken);
      const email = (decoded.email || '').trim().toLowerCase();
      if (!email) {
        res.status(400).json({error: 'Verified Firebase account email is required.'});
        return;
      }
      const signInProvider = decoded.firebase?.sign_in_provider;
      if (signInProvider === 'password' && decoded.email_verified === false) {
        res.status(403).json({error: 'Please verify your email address before signing in.'});
        return;
      }

      const displayName =
        (body.name?.trim() || decoded.name || email.split('@')[0] || 'OpslyDesk User').trim();
      const avatarUrl = typeof decoded.picture === 'string' ? decoded.picture : undefined;

      let user = multiStore.users.find((u) => u.email.toLowerCase() === email);
      const mode = body.mode || 'login';
      let targetWs: WorkspacePayload | null = null;

      if (mode === 'invite' && body.inviteToken) {
        let matchedOrg: WorkspacePayload | null = null;
        let matchedInv: OrganizationInvitation | null = null;
        for (const orgWs of Object.values(multiStore.organizations)) {
          const inv = orgWs.invitations.find((i) => i.token === body.inviteToken);
          if (inv) {
            matchedOrg = orgWs;
            matchedInv = inv;
            break;
          }
        }
        if (!matchedOrg || !matchedInv) {
          res.status(404).json({error: 'Invitation link not found or expired.'});
          return;
        }
        if (matchedInv.acceptedAt) {
          res.status(409).json({error: 'This invitation link has already been accepted.'});
          return;
        }
        if (!user) {
          user = {
            id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            name: displayName,
            email,
            passwordHash: 'oauth:firebase',
            authProviders: ['google'],
            avatarUrl,
            createdAt: new Date().toISOString(),
          };
          multiStore.users.push(user);
        }
        const alreadyMember = matchedOrg.agents.some((a) => a.email.toLowerCase() === email);
        if (!alreadyMember) {
          const safeRole = normalizeRoleId(matchedInv.roleId);
          const consumesSeat = roleConsumesSeat(safeRole);
          if (consumesSeat && !enforceSeatAllowance(matchedOrg, res)) return;
          const member: Agent = {
            id: `ag-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            name: displayName,
            role: normalizeRoleDisplay(safeRole),
            roleId: safeRole,
            email,
            team: matchedInv.team,
            avatar: avatarUrl || '/src/assets/images/avatar_priya_patel_1796453542116.jpg',
            activeSeat: consumesSeat,
          };
          matchedOrg.agents.push(member);
          matchedInv.acceptedBy = member.name;
          matchedInv.acceptedAt = new Date().toISOString();
          appendAudit(matchedOrg, {
            actorName: member.name,
            actorRole: member.role,
            module: 'Team & Org',
            entityId: member.id,
            action: 'INVITE_ACCEPTED',
            summary: `${member.name} joined ${matchedOrg.organization.name} via Firebase Auth (${matchedInv.id})`,
          });
        }
        targetWs = matchedOrg;
      } else if (mode === 'claim_demo') {
        if (multiStore.demoWorkspaceClaimed) {
          res.status(409).json({error: 'The seeded workspace has already been claimed.'});
          return;
        }
        const demoWs = multiStore.organizations[multiStore.defaultOrgId];
        if (!demoWs) {
          res.status(404).json({error: 'Seeded demo workspace not found.'});
          return;
        }
        if (!user) {
          user = {
            id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
            name: displayName,
            email,
            passwordHash: 'oauth:firebase',
            authProviders: ['google'],
            avatarUrl,
            createdAt: new Date().toISOString(),
          };
          multiStore.users.push(user);
        }
        const adminMember =
          demoWs.agents.find((a) => normalizeEnterpriseRole(a.roleId) === 'super_admin') || demoWs.agents[0];
        if (adminMember) {
          adminMember.name = displayName;
          adminMember.email = email;
          if (avatarUrl) adminMember.avatar = avatarUrl;
        }
        multiStore.demoWorkspaceClaimed = true;
        appendAudit(demoWs, {
          actorName: displayName,
          actorRole: 'Super Administrator',
          module: 'Security',
          entityId: demoWs.organization.id,
          action: 'ADMIN_CLAIMED',
          summary: `${displayName} claimed Super Administrator access for ${demoWs.organization.name} via Firebase Auth`,
        });
        targetWs = demoWs;
      } else {
        const memberships = user ? getUserMemberships(user) : [];
        if (user && memberships.length > 0 && mode !== 'register') {
          targetWs = multiStore.organizations[memberships[0].orgId];
          appendAudit(targetWs, {
            actorName: user.name,
            actorRole: memberships[0].role,
            module: 'Security',
            entityId: user.id,
            action: 'FIREBASE_SIGN_IN',
            summary: `${user.name} signed in via Firebase Authentication`,
          });
        } else {
          if (!user) {
            user = {
              id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
              name: displayName,
              email,
              passwordHash: 'oauth:firebase',
              authProviders: ['google'],
              avatarUrl,
              createdAt: new Date().toISOString(),
            };
            multiStore.users.push(user);
          }

          // If seeded default workspace has an existing member record with this email (e.g. demo admin/employee), link directly
          const defaultWs = multiStore.organizations[multiStore.defaultOrgId];
          const existingSeedMember = defaultWs?.agents.find((a) => a.email.toLowerCase() === email);
          if (existingSeedMember && mode !== 'register') {
            targetWs = defaultWs;
          } else {
            const firstName = displayName.split(/\s+/)[0] || 'Operations';
            const orgName = body.orgName?.trim() || `${firstName}'s IT Workspace`;
            const baseSlug =
              orgName
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '-')
                .replace(/^-|-$/g, '') || 'org';
            const orgId = `org-${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;
            const validPlan: PlanTierId =
              body.planId === 'starter' || body.planId === 'enterprise' ? body.planId : 'growth';
            const newWs = createFreshOrganizationWorkspace({
              orgId,
              orgName,
              slug: baseSlug,
              planId: validPlan,
              founderName: user.name,
              founderEmail: user.email,
            });
            if (avatarUrl && newWs.agents[0]) newWs.agents[0].avatar = avatarUrl;
            multiStore.organizations[orgId] = newWs;
            targetWs = newWs;
          }
        }
      }

      saveStore();
      const sessionToken = createSession(user.id, targetWs.organization.id);
      const membership = getUserMemberships(user).find((m) => m.orgId === targetWs!.organization.id);
      res.json({
        token: sessionToken,
        user: serializeAuthUser(user),
        workspace: serializeOrgWorkspace(targetWs, user, membership),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Firebase token verification failed.';
      res.status(401).json({error: msg});
    }
  });

  app.post('/api/auth/claim-demo', (req, res) => {
    if (multiStore.demoWorkspaceClaimed) {
      res.status(409).json({
        error: 'The seeded workspace has already been claimed. Sign in or register a new organization.',
      });
      return;
    }

    const {name, email, password} = req.body as {
      name?: string;
      email?: string;
      password?: string;
    };
    const cleanEmail = email?.trim().toLowerCase() || '';
    if (!name?.trim() || !cleanEmail || !cleanEmail.includes('@')) {
      res.status(400).json({error: 'Full name and valid email are required.'});
      return;
    }
    if (!password || password.length < 8) {
      res.status(400).json({error: 'Password must be at least 8 characters.'});
      return;
    }
    if (multiStore.users.some((u) => u.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({error: 'An account with this email already exists.'});
      return;
    }

    const demoWs = multiStore.organizations[multiStore.defaultOrgId];
    if (!demoWs) {
      res.status(404).json({error: 'Seeded demo workspace not found.'});
      return;
    }

    const user: StoredUserAccount = {
      id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      name: name.trim(),
      email: cleanEmail,
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    };
    multiStore.users.push(user);

    const adminMember =
      demoWs.agents.find((a) => normalizeEnterpriseRole(a.roleId) === 'super_admin') || demoWs.agents[0];
    if (adminMember) {
      adminMember.name = user.name;
      adminMember.email = user.email;
    }
    multiStore.demoWorkspaceClaimed = true;
    appendAudit(demoWs, {
      actorName: user.name,
      actorRole: 'Super Administrator',
      module: 'Security',
      entityId: demoWs.organization.id,
      action: 'ADMIN_CLAIMED',
      summary: `${user.name} claimed primary Admin access for ${demoWs.organization.name}`,
    });
    saveStore();

    const token = createSession(user.id, demoWs.organization.id);
    const membership = getUserMemberships(user).find((m) => m.orgId === demoWs.organization.id);
    res.status(201).json({
      token,
      user: serializeAuthUser(user),
      workspace: serializeOrgWorkspace(demoWs, user, membership),
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const rawToken = extractBearerToken(req);
    if (rawToken) {
      const tokenHash = hashSessionToken(rawToken);
      multiStore.sessions = multiStore.sessions.filter((s) => s.tokenHash !== tokenHash);
      saveStore();
    }
    res.json({ok: true});
  });

  // --- ORGANIZATION WORKSPACE & SIGNUP & INVITATIONS ---
  app.get('/api/workspace', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    ctx.session.activeOrgId = ws.organization.id;
    saveStore();
    res.json(serializeOrgWorkspace(ws, ctx.user, ctx.membership));
  });

  app.post('/api/organizations/signup', (req, res) => {
    const auth = getSessionByRawToken(extractBearerToken(req));
    if (!auth) {
      res.status(401).json({error: 'Please sign in before creating an additional organization workspace.'});
      return;
    }

    const {orgName, planId} = req.body as {
      orgName?: string;
      planId?: PlanTierId;
    };
    if (!orgName?.trim()) {
      res.status(400).json({error: 'Organization name is required.'});
      return;
    }

    const baseSlug =
      orgName
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'org';
    const orgId = `org-${baseSlug}-${crypto.randomBytes(3).toString('hex')}`;
    const validPlan: PlanTierId =
      planId === 'starter' || planId === 'enterprise' ? planId : 'growth';

    const newWs = createFreshOrganizationWorkspace({
      orgId,
      orgName: orgName.trim(),
      slug: baseSlug,
      planId: validPlan,
      founderName: auth.user.name,
      founderEmail: auth.user.email,
    });

    multiStore.organizations[orgId] = newWs;
    auth.session.activeOrgId = orgId;
    saveStore();
    res.status(201).json({
      orgId,
      founderId: newWs.agents[0].id,
      user: serializeAuthUser(auth.user),
      workspace: serializeOrgWorkspace(newWs, auth.user),
    });
  });

  app.post('/api/teams', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'team', 'create')) return;
    const {name, actorName, actorRole} = req.body as {
      name?: string;
      actorName?: string;
      actorRole?: string;
    };
    const trimmed = name?.trim();
    if (!trimmed) {
      res.status(400).json({error: 'Team name is required.'});
      return;
    }
    if (!ws.teams.includes(trimmed)) {
      ws.teams.push(trimmed);
      appendAudit(ws, {
        actorName,
        actorRole,
        module: 'Team & Org',
        entityId: ws.organization.id,
        action: 'TEAM_CREATED',
        summary: `Added routing team "${trimmed}" to ${ws.organization.name}`,
      });
      saveStore();
      broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'team'});
    }
    res.status(201).json({teams: ws.teams});
  });

  app.post('/api/categories', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'team', 'create')) return;
    const {name, actorName, actorRole} = req.body as {
      name?: string;
      actorName?: string;
      actorRole?: string;
    };
    const trimmed = name?.trim();
    if (!trimmed) {
      res.status(400).json({error: 'Category name is required.'});
      return;
    }
    if (!ws.categories.includes(trimmed)) {
      ws.categories.push(trimmed);
      appendAudit(ws, {
        actorName,
        actorRole,
        module: 'Team & Org',
        entityId: ws.organization.id,
        action: 'CATEGORY_CREATED',
        summary: `Added ticket category "${trimmed}" to ${ws.organization.name}`,
      });
      saveStore();
      broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'team'});
    }
    res.status(201).json({categories: ws.categories});
  });

  app.post('/api/invitations', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'team', 'approve')) return;

    const {roleId, team, invitedEmail, actorName, actorRole} = req.body as {
      roleId?: RoleId;
      team?: string;
      invitedEmail?: string;
      actorName?: string;
      actorRole?: string;
    };
    const safeRole: RoleId = normalizeRoleId(roleId || 'service_desk_agent');
    const token = `inv_${crypto.randomBytes(16).toString('hex')}`;
    const invite: OrganizationInvitation = {
      id: nextPrefixedId('INV', ws.invitations, 100),
      token,
      orgId: ws.organization.id,
      orgName: ws.organization.name,
      roleId: safeRole,
      team: team?.trim() || ws.teams[0] || 'Core Triage',
      invitedBy: actorName || ws.agents[0]?.name || 'Admin',
      invitedEmail: invitedEmail?.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    ws.invitations.unshift(invite);
    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Team & Org',
      entityId: invite.id,
      action: 'INVITE_CREATED',
      summary: `Generated ${safeRole} invitation link for team "${invite.team}"`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'team'});
    res.status(201).json(invite);
  });

  app.get('/api/invitations/:token', (req, res) => {
    const token = String(req.params.token || '').trim();
    if (!token) {
      res.status(400).json({error: 'Invitation token is required.'});
      return;
    }

    for (const orgWs of Object.values(multiStore.organizations)) {
      const inv = orgWs.invitations.find((i) => i.token === token);
      if (inv) {
        res.json({
          id: inv.id,
          orgId: orgWs.organization.id,
          orgName: orgWs.organization.name,
          roleId: inv.roleId,
          team: inv.team,
          invitedBy: inv.invitedBy,
          accepted: Boolean(inv.acceptedAt),
        });
        return;
      }
    }

    res.status(404).json({error: 'Invitation link not found or expired.'});
  });

  app.post('/api/invitations/:token/accept', (req, res) => {
    const token = String(req.params.token || '').trim();
    const {name, email, password} = req.body as {
      name?: string;
      email?: string;
      password?: string;
    };
    const cleanEmail = email?.trim().toLowerCase() || '';
    if (!name?.trim() || !cleanEmail || !cleanEmail.includes('@')) {
      res.status(400).json({error: 'Full name and valid work email are required to accept an invitation.'});
      return;
    }
    if (!password || password.length < 8) {
      res.status(400).json({error: 'Please enter a password of at least 8 characters.'});
      return;
    }

    for (const orgWs of Object.values(multiStore.organizations)) {
      const inv = orgWs.invitations.find((i) => i.token === token);
      if (!inv) continue;

      if (inv.acceptedAt) {
        res.status(409).json({error: 'This invitation link has already been accepted.'});
        return;
      }

      let user = multiStore.users.find((u) => u.email.toLowerCase() === cleanEmail);
      if (user) {
        if (!verifyPassword(password, user.passwordHash)) {
          res.status(401).json({
            error: 'An account with this email already exists. Enter its matching password to accept.',
          });
          return;
        }
      } else {
        user = {
          id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          name: name.trim(),
          email: cleanEmail,
          passwordHash: hashPassword(password),
          createdAt: new Date().toISOString(),
        };
        multiStore.users.push(user);
      }

      const normalizedInvRole = normalizeRoleId(inv.roleId);
      const consumesSeat = roleConsumesSeat(normalizedInvRole);
      if (consumesSeat && !enforceSeatAllowance(orgWs, res)) return;

      const member: Agent = {
        id: `ag-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name: name.trim(),
        role: normalizeRoleDisplay(normalizedInvRole),
        roleId: normalizedInvRole,
        email: cleanEmail,
        team: inv.team,
        avatar: '/src/assets/images/avatar_priya_patel_1796453542116.jpg',
        activeSeat: consumesSeat,
      };

      orgWs.agents.push(member);
      inv.acceptedBy = member.name;
      inv.acceptedAt = new Date().toISOString();

      appendAudit(orgWs, {
        actorName: member.name,
        actorRole: member.role,
        module: 'Team & Org',
        entityId: member.id,
        action: 'INVITE_ACCEPTED',
        summary: `${member.name} joined ${orgWs.organization.name} as ${member.role} (${member.team}) via invitation ${inv.id}`,
      });
      saveStore();
      const sessionToken = createSession(user.id, orgWs.organization.id);
      broadcastEvent(orgWs.organization.id, {type: 'workspace:updated', module: 'team'});

      res.status(201).json({
        token: sessionToken,
        orgId: orgWs.organization.id,
        member,
        user: serializeAuthUser(user),
        workspace: serializeOrgWorkspace(orgWs, user),
      });
      return;
    }

    res.status(404).json({error: 'Invitation link not found.'});
  });

  // --- TICKETS & ATTACHMENTS & WATCHERS & BULK (ORG-SCOPED) ---
  app.get('/api/tickets/duplicates', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'view')) return;
    const q = String(req.query.q || '').trim().toLowerCase();
    if (q.length < 3) {
      res.json({duplicates: []});
      return;
    }
    const tokens = q.split(/\s+/).filter((t) => t.length >= 3);
    if (tokens.length === 0) {
      res.json({duplicates: []});
      return;
    }
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const candidates = ws.tickets
      .filter((t) => t.status !== 'closed' && t.status !== 'cancelled')
      .filter((t) =>
        canAccessTicket(ctx.membership.roleId, ctx.user.email, ctx.membership.agentId, ctx.membership.team, t),
      )
      .map((t) => {
        const hay = `${t.subject} ${t.description} ${t.category}`.toLowerCase();
        const hits = tokens.reduce((acc, tok) => acc + (hay.includes(tok) ? 1 : 0), 0);
        return {ticket: t, hits};
      })
      .filter((item) => item.hits > 0)
      .sort((a, b) => b.hits - a.hits)
      .slice(0, 5)
      .map((item) => ({
        id: item.ticket.id,
        ticketNumber: item.ticket.ticketNumber || item.ticket.id,
        subject: item.ticket.subject,
        status: item.ticket.lifecycleStatus || item.ticket.status,
        priority: item.ticket.priority,
        category: item.ticket.category,
      }));
    res.json({duplicates: candidates});
  });

  app.post('/api/tickets', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'create')) return;
    if (!enforceTicketAllowance(ws, res)) return;

    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const body = req.body as Partial<Ticket> & {actorName?: string; actorRole?: string};
    if (!body.subject?.trim()) {
      res.status(400).json({error: 'Ticket subject is required.'});
      return;
    }

    const now = new Date().toISOString();
    const impact: TicketImpact = body.impact || 'user';
    const urgency: TicketUrgency = body.urgency || body.priority || 'medium';
    const priority: TicketPriority =
      body.priority || (body.impact || body.urgency ? calculateItilPriority(impact, urgency) : 'medium');
    const team = body.team?.trim() || body.queue?.trim() || ws.teams[0] || 'Core Triage';
    const status: TicketStatus =
      body.lifecycleStatus ? lifecycleToTicketStatus(body.lifecycleStatus) : (body.status as TicketStatus) || 'open';
    const assigneeId = body.assigneeId ?? null;
    const lifecycleStatus: IncidentLifecycleStatus =
      body.lifecycleStatus || ticketStatusToLifecycle(status, assigneeId);
    const kind: TicketKind = (body.kind as TicketKind) || 'incident';
    const newId = nextPrefixedId('OPS', ws.tickets, 1040);
    const numericPart = newId.replace(/\D/g, '') || String(Date.now()).slice(-4);
    const ticketNumber = `${kind === 'request' ? 'REQ' : 'INC'}-${numericPart}`;
    const deadlines = computeTicketDeadlines(ws, priority);

    const ticket: Ticket = {
      id: newId,
      ticketNumber,
      subject: body.subject.trim(),
      description: body.description?.trim() || 'No additional description provided.',
      kind,
      category: body.category?.trim() || ws.categories[0] || 'General Support',
      team,
      queue: body.queue?.trim() || team,
      status,
      lifecycleStatus,
      priority,
      impact,
      urgency,
      department: body.department?.trim() || team,
      requesterName: body.requesterName?.trim() || ctx.user.name || body.actorName || 'Internal Employee',
      requesterEmail: body.requesterEmail?.trim() || ctx.user.email || 'employee@company.internal',
      assigneeId,
      watchers: Array.isArray(body.watchers) ? body.watchers : [],
      attachments: [],
      assetId: body.assetId ?? null,
      linkedIncidentIds: Array.isArray(body.linkedIncidentIds) ? body.linkedIncidentIds : [],
      duplicateOfId: body.duplicateOfId ?? null,
      escalated: false,
      escalationLevel: 0,
      reopenCount: 0,
      slaResponseDueAt: deadlines.responseDueAt,
      slaDueAt: deadlines.resolutionDueAt,
      slaFlag: 'on_track',
      slaPausedAt: null,
      slaPausedMinutes: 0,
      slaFirstResponseMet: false,
      createdAt: now,
      updatedAt: now,
      channel: body.channel || 'Portal',
      comments: [],
      history: [
        {
          id: `TH-${Date.now()}-1`,
          timestamp: now,
          actorName: body.actorName || ctx.user.name,
          field: 'created',
          newValue: `${ticketNumber} (${priority})`,
          note: `Logged via ${body.channel || 'Portal'}`,
        },
      ],
    };

    const matchedRule = (ws.automationRules || []).find((rule) => {
      if (!rule.enabled) return false;
      if (rule.matchKind !== 'any' && rule.matchKind !== ticket.kind) return false;
      if (rule.matchCategory && rule.matchCategory !== 'any' && rule.matchCategory !== ticket.category) {
        return false;
      }
      if (rule.matchKeyword.trim()) {
        const kw = rule.matchKeyword.trim().toLowerCase();
        const hay = `${ticket.subject} ${ticket.description}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    if (matchedRule) {
      if (matchedRule.actionTeam) {
        ticket.team = matchedRule.actionTeam;
        ticket.queue = matchedRule.actionTeam;
      }
      if (matchedRule.actionPriority && !body.priority) {
        ticket.priority = matchedRule.actionPriority;
        const ruleDeadlines = computeTicketDeadlines(ws, matchedRule.actionPriority);
        ticket.slaResponseDueAt = ruleDeadlines.responseDueAt;
        ticket.slaDueAt = ruleDeadlines.resolutionDueAt;
      }
      if (!ticket.assigneeId && matchedRule.actionAssigneeId) {
        const validAssignee = ws.agents.find((a) => a.id === matchedRule.actionAssigneeId);
        if (validAssignee) {
          ticket.assigneeId = validAssignee.id;
          ticket.lifecycleStatus = ticketStatusToLifecycle(ticket.status, validAssignee.id);
        }
      }
      matchedRule.runsCount += 1;
      ticket.comments.push({
        id: `c-auto-${Date.now()}`,
        authorName: 'Routing Automation',
        authorRole: 'system',
        visibility: 'internal',
        body: `Matched rule "${matchedRule.name}" (${matchedRule.id}) — routed to ${ticket.team}.`,
        createdAt: now,
      });
    }

    ticket.slaFlag = computeStoredSlaFlag(ws, ticket);

    if (ticket.assigneeId) {
      const assignedAgent = ws.agents.find((a) => a.id === ticket.assigneeId);
      if (assignedAgent) {
        pushNotification(ws, {
          recipientEmail: assignedAgent.email,
          type: 'ticket_assigned',
          title: `Assigned ${ticket.ticketNumber}: ${ticket.subject}`,
          message: `${ticket.priority.toUpperCase()} priority ticket routed to ${ticket.team}.`,
          entityModule: 'tickets',
          entityId: ticket.id,
        });
      }
    }

    ws.tickets.unshift(ticket);
    ws.subscription.monthlyTicketsUsed += 1;
    const todayStat = ws.dailyStats[ws.dailyStats.length - 1];
    if (todayStat) todayStat.opened += 1;

    appendAudit(ws, {
      actorName: body.actorName || ctx.user.name,
      actorRole: body.actorRole || ctx.membership.role,
      module: 'Tickets',
      entityId: ticket.id,
      action: matchedRule ? 'TICKET_CREATED_AUTOMATED' : 'TICKET_CREATED',
      summary: `Created ${ticket.kind} ${ticket.ticketNumber} (${ticket.priority} · Team: ${ticket.team})${
        matchedRule ? ` via rule ${matchedRule.id}` : ''
      }: ${ticket.subject}`,
      afterValue: ticket.status,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: ticket.id});
    res.status(201).json(ticket);
  });

  app.post('/api/tickets/bulk', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'edit')) return;
    const {ids, status, priority, assigneeId, team, actorName, actorRole} = req.body as {
      ids?: string[];
      status?: TicketStatus;
      priority?: TicketPriority;
      assigneeId?: string | null;
      team?: string;
      actorName?: string;
      actorRole?: string;
    };
    if (!Array.isArray(ids) || ids.length === 0) {
      res.status(400).json({error: 'Select at least one ticket for bulk update.'});
      return;
    }

    const now = new Date().toISOString();
    let updatedCount = 0;

    for (const id of ids) {
      const ticket = ws.tickets.find((t) => t.id === id);
      if (!ticket) continue;
      const changes: string[] = [];

      if (status && status !== ticket.status) {
        if (
          (status === 'resolved' || status === 'closed') &&
          ticket.status !== 'resolved' &&
          ticket.status !== 'closed'
        ) {
          const todayStat = ws.dailyStats[ws.dailyStats.length - 1];
          if (todayStat) todayStat.resolved += 1;
        }
        changes.push(`Status: ${ticket.status} -> ${status}`);
        ticket.status = status;
      }
      if (priority && priority !== ticket.priority) {
        changes.push(`Priority: ${ticket.priority} -> ${priority}`);
        ticket.priority = priority;
        ticket.slaDueAt = computeSlaDueAt(ws, priority);
      }
      if (assigneeId !== undefined && assigneeId !== ticket.assigneeId) {
        const agent = ws.agents.find((a) => a.id === assigneeId);
        changes.push(agent ? `Assigned to ${agent.name}` : 'Unassigned');
        ticket.assigneeId = assigneeId;
      }
      if (team && team !== ticket.team) {
        changes.push(`Team: ${ticket.team} -> ${team}`);
        ticket.team = team;
        ticket.queue = team;
      }

      if (changes.length > 0) {
        ticket.slaFlag = computeStoredSlaFlag(ws, ticket);
        ticket.updatedAt = now;
        ticket.comments.push({
          id: `sys-bulk-${Date.now()}-${id}`,
          authorName: actorName || 'System',
          authorRole: 'system',
          visibility: 'internal',
          body: `Bulk update: ${changes.join(' · ')}`,
          createdAt: now,
        });
        updatedCount += 1;
      }
    }

    if (updatedCount > 0) {
      appendAudit(ws, {
        actorName,
        actorRole,
        module: 'Tickets',
        entityId: ids.slice(0, 3).join(','),
        action: 'BULK_UPDATE',
        summary: `Applied bulk update across ${updatedCount} tickets`,
      });
      saveStore();
      broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: 'bulk'});
    }

    res.json({updatedCount});
  });

  app.patch('/api/tickets/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'edit')) return;
    const ticket = ws.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({error: 'Ticket not found.'});
      return;
    }
    if (!checkTicketResourceAccess(req, res, ticket)) return;

    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const updates = req.body as Partial<Ticket> & {actorName?: string; actorRole?: string};
    const actor = updates.actorName || ctx.user.name;
    const now = new Date().toISOString();
    const auditLogs: string[] = [];

    const nextStatus = updates.lifecycleStatus
      ? lifecycleToTicketStatus(updates.lifecycleStatus)
      : updates.status;

    if (nextStatus && nextStatus !== ticket.status) {
      const prevStatus = ticket.status;
      if (
        (nextStatus === 'resolved' || nextStatus === 'closed') &&
        prevStatus !== 'resolved' &&
        prevStatus !== 'closed'
      ) {
        const todayStat = ws.dailyStats[ws.dailyStats.length - 1];
        if (todayStat) todayStat.resolved += 1;
        if (nextStatus === 'resolved') ticket.resolvedAt = now;
        if (nextStatus === 'closed') ticket.closedAt = now;
      }
      applyTicketPauseResume(ws, ticket, prevStatus, nextStatus, new Date());
      auditLogs.push(`Status: ${prevStatus} -> ${nextStatus}`);
      appendTicketHistory(ticket, actor, 'status', prevStatus, nextStatus);
      appendAudit(ws, {
        actorName: actor,
        actorRole: updates.actorRole || ctx.membership.role,
        module: 'Tickets',
        entityId: ticket.id,
        action: 'STATUS_UPDATED',
        summary: `Changed ${ticket.ticketNumber || ticket.id} status from ${prevStatus} to ${nextStatus}`,
        beforeValue: prevStatus,
        afterValue: nextStatus,
      });
      ticket.status = nextStatus;
      ticket.lifecycleStatus = updates.lifecycleStatus || ticketStatusToLifecycle(nextStatus, ticket.assigneeId);
    } else if (updates.lifecycleStatus && updates.lifecycleStatus !== ticket.lifecycleStatus) {
      ticket.lifecycleStatus = updates.lifecycleStatus;
    }

    if (updates.impact) ticket.impact = updates.impact;
    if (updates.urgency) ticket.urgency = updates.urgency;
    const derivedPriority =
      updates.priority ||
      ((updates.impact || updates.urgency) && ticket.impact && ticket.urgency
        ? calculateItilPriority(ticket.impact, ticket.urgency)
        : undefined);

    if (derivedPriority && derivedPriority !== ticket.priority) {
      auditLogs.push(`Priority: ${ticket.priority} -> ${derivedPriority}`);
      appendTicketHistory(ticket, actor, 'priority', ticket.priority, derivedPriority);
      appendAudit(ws, {
        actorName: actor,
        actorRole: updates.actorRole || ctx.membership.role,
        module: 'Tickets',
        entityId: ticket.id,
        action: 'PRIORITY_UPDATED',
        summary: `Changed ${ticket.id} priority from ${ticket.priority} to ${derivedPriority}`,
        beforeValue: ticket.priority,
        afterValue: derivedPriority,
      });
      ticket.priority = derivedPriority;
      const dl = computeTicketDeadlines(ws, derivedPriority);
      ticket.slaDueAt = dl.resolutionDueAt;
    }

    if (updates.category && updates.category !== ticket.category) {
      auditLogs.push(`Category: ${ticket.category} -> ${updates.category}`);
      appendTicketHistory(ticket, actor, 'category', ticket.category, updates.category);
      ticket.category = updates.category;
    }
    if (updates.team && updates.team !== ticket.team) {
      auditLogs.push(`Team: ${ticket.team} -> ${updates.team}`);
      appendTicketHistory(ticket, actor, 'team', ticket.team, updates.team);
      appendAudit(ws, {
        actorName: actor,
        actorRole: updates.actorRole || ctx.membership.role,
        module: 'Tickets',
        entityId: ticket.id,
        action: 'TEAM_ROUTED',
        summary: `Routed ${ticket.id} to team ${updates.team}`,
        beforeValue: ticket.team,
        afterValue: updates.team,
      });
      ticket.team = updates.team;
      ticket.queue = updates.team;
    }
    if (updates.queue && updates.queue !== ticket.queue) {
      auditLogs.push(`Queue: ${ticket.queue} -> ${updates.queue}`);
      ticket.queue = updates.queue;
    }
    if (updates.kind && updates.kind !== ticket.kind) {
      auditLogs.push(`Type: ${ticket.kind} -> ${updates.kind}`);
      ticket.kind = updates.kind;
    }

    if (updates.assigneeId !== undefined && updates.assigneeId !== ticket.assigneeId) {
      const nextAgent = ws.agents.find((a) => a.id === updates.assigneeId);
      auditLogs.push(nextAgent ? `Assigned to ${nextAgent.name}` : 'Unassigned ticket');
      appendTicketHistory(ticket, actor, 'assignee', ticket.assigneeId || 'unassigned', nextAgent?.name || 'unassigned');
      appendAudit(ws, {
        actorName: actor,
        actorRole: updates.actorRole || ctx.membership.role,
        module: 'Tickets',
        entityId: ticket.id,
        action: 'ASSIGNEE_UPDATED',
        summary: nextAgent ? `Assigned ${ticket.id} to ${nextAgent.name}` : `Unassigned ${ticket.id}`,
        afterValue: nextAgent?.name || 'Unassigned',
      });
      ticket.assigneeId = updates.assigneeId;
      if (ticket.status === 'open') {
        ticket.lifecycleStatus = ticketStatusToLifecycle(ticket.status, ticket.assigneeId);
      }
      if (nextAgent) {
        pushNotification(ws, {
          recipientEmail: nextAgent.email,
          type: 'ticket_assigned',
          title: `Ticket Assigned: ${ticket.ticketNumber || ticket.id}`,
          message: `${ticket.subject} (${ticket.priority.toUpperCase()}) assigned by ${actor}.`,
          entityModule: 'tickets',
          entityId: ticket.id,
        });
      }
    }

    if (updates.assetId !== undefined && updates.assetId !== ticket.assetId) {
      const nextAsset = ws.assets.find((a) => a.id === updates.assetId);
      auditLogs.push(nextAsset ? `Linked asset ${nextAsset.id}` : 'Unlinked asset');
      appendAudit(ws, {
        actorName: actor,
        actorRole: updates.actorRole || ctx.membership.role,
        module: 'Tickets',
        entityId: ticket.id,
        action: 'ASSET_LINKED',
        summary: nextAsset ? `Linked ${nextAsset.id} to ${ticket.id}` : `Unlinked asset from ${ticket.id}`,
      });
      ticket.assetId = updates.assetId;
    }

    if (updates.duplicateOfId !== undefined) ticket.duplicateOfId = updates.duplicateOfId;
    if (Array.isArray(updates.linkedIncidentIds)) ticket.linkedIncidentIds = updates.linkedIncidentIds;
    if (updates.subject?.trim()) ticket.subject = updates.subject.trim();

    if (auditLogs.length > 0) {
      ticket.comments.push({
        id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorName: actor,
        authorRole: 'system',
        visibility: 'internal',
        body: auditLogs.join(' · '),
        createdAt: now,
      });
    }

    ticket.slaFlag = computeStoredSlaFlag(ws, ticket);
    ticket.updatedAt = now;
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: ticket.id});
    res.json(ticket);
  });

  app.post('/api/tickets/:id/escalate', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'edit')) return;
    const ticket = ws.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({error: 'Ticket not found.'});
      return;
    }
    if (!checkTicketResourceAccess(req, res, ticket)) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {reason, targetTeam, elevatePriority} = req.body as {
      reason?: string;
      targetTeam?: string;
      elevatePriority?: boolean;
    };
    const now = new Date().toISOString();
    ticket.escalated = true;
    ticket.escalationLevel = (ticket.escalationLevel || 0) + 1;
    if (targetTeam?.trim()) {
      ticket.team = targetTeam.trim();
      ticket.queue = targetTeam.trim();
    }
    if (elevatePriority) {
      const nextPrio: Record<TicketPriority, TicketPriority> = {
        low: 'medium',
        medium: 'high',
        high: 'critical',
        critical: 'critical',
      };
      ticket.priority = nextPrio[ticket.priority];
      ticket.slaDueAt = computeSlaDueAt(ws, ticket.priority);
    }
    ticket.updatedAt = now;
    const msg = `Escalated to Tier ${ticket.escalationLevel} (${ticket.team})${reason ? `: ${reason.trim()}` : ''}`;
    appendTicketHistory(ticket, ctx.user.name, 'escalation', undefined, `Level ${ticket.escalationLevel}`, msg);
    ticket.comments.push({
      id: `sys-esc-${Date.now()}`,
      authorName: ctx.user.name,
      authorRole: 'system',
      visibility: 'internal',
      body: msg,
      createdAt: now,
    });
    ws.slaEvents = ws.slaEvents || [];
    ws.slaEvents.unshift({
      id: `SLAE-${Date.now()}`,
      ticketId: ticket.id,
      eventType: 'escalated',
      timestamp: now,
      detail: `${ticket.ticketNumber || ticket.id}: ${msg}`,
    });
    const manager = ws.agents.find((a) =>
      ['service_desk_manager', 'it_manager', 'super_admin'].includes(normalizeEnterpriseRole(a.roleId)),
    );
    if (manager) {
      pushNotification(ws, {
        recipientEmail: manager.email,
        type: 'sla_warning',
        title: `Escalated Incident: ${ticket.ticketNumber || ticket.id}`,
        message: `${ticket.subject} escalated by ${ctx.user.name}.`,
        entityModule: 'tickets',
        entityId: ticket.id,
      });
    }
    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'Tickets',
      entityId: ticket.id,
      action: 'TICKET_ESCALATED',
      summary: msg,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: ticket.id});
    res.json(ticket);
  });

  app.post('/api/tickets/:id/reopen', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'create')) return;
    const ticket = ws.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({error: 'Ticket not found.'});
      return;
    }
    if (!checkTicketResourceAccess(req, res, ticket)) return;
    if (ticket.status !== 'resolved' && ticket.status !== 'closed') {
      res.status(400).json({error: 'Only resolved or closed tickets can be reopened.'});
      return;
    }
    const closedTime = new Date(ticket.closedAt || ticket.resolvedAt || ticket.updatedAt).getTime();
    const ageDays = (Date.now() - closedTime) / (1000 * 3600 * 24);
    if (ageDays > 14) {
      res.status(400).json({
        error: 'Reopen window expired (policy allows reopening within 14 days of closure). Please create a new incident.',
      });
      return;
    }
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {reason} = req.body as {reason?: string};
    const now = new Date().toISOString();
    const prev = ticket.status;
    ticket.status = 'in_progress';
    ticket.lifecycleStatus = 'In Progress';
    ticket.reopenCount = (ticket.reopenCount || 0) + 1;
    ticket.reopenedAt = now;
    ticket.slaDueAt = computeSlaDueAt(ws, ticket.priority);
    ticket.slaFlag = computeStoredSlaFlag(ws, ticket);
    ticket.updatedAt = now;
    const note = `Reopened (#${ticket.reopenCount}) by ${ctx.user.name}${reason ? `: ${reason.trim()}` : ''}`;
    appendTicketHistory(ticket, ctx.user.name, 'reopened', prev, 'in_progress', note);
    ticket.comments.push({
      id: `sys-reopen-${Date.now()}`,
      authorName: ctx.user.name,
      authorRole: 'system',
      visibility: 'public',
      body: note,
      createdAt: now,
    });
    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'Tickets',
      entityId: ticket.id,
      action: 'TICKET_REOPENED',
      summary: `${ticket.ticketNumber || ticket.id}: ${note}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: ticket.id});
    res.json(ticket);
  });

  app.post('/api/tickets/:id/link', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'edit')) return;
    const ticket = ws.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({error: 'Ticket not found.'});
      return;
    }
    const {relatedTicketId, markDuplicate} = req.body as {
      relatedTicketId?: string;
      markDuplicate?: boolean;
    };
    const related = ws.tickets.find((t) => t.id === relatedTicketId);
    if (!related || related.id === ticket.id) {
      res.status(400).json({error: 'Valid distinct target ticket ID is required.'});
      return;
    }
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    ticket.linkedIncidentIds = Array.from(new Set([...(ticket.linkedIncidentIds || []), related.id]));
    related.linkedIncidentIds = Array.from(new Set([...(related.linkedIncidentIds || []), ticket.id]));
    if (markDuplicate) {
      ticket.duplicateOfId = related.id;
    }
    const now = new Date().toISOString();
    ticket.updatedAt = now;
    appendTicketHistory(
      ticket,
      ctx.user.name,
      markDuplicate ? 'duplicate_of' : 'linked_incident',
      undefined,
      related.ticketNumber || related.id,
    );
    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'Tickets',
      entityId: ticket.id,
      action: markDuplicate ? 'INCIDENT_MARKED_DUPLICATE' : 'INCIDENT_LINKED',
      summary: `Linked ${ticket.id} <-> ${related.id}${markDuplicate ? ' (duplicate)' : ''}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: ticket.id});
    res.json(ticket);
  });

  app.post('/api/tickets/:id/watchers', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'edit')) return;
    const ticket = ws.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({error: 'Ticket not found.'});
      return;
    }
    const {agentId, action, actorName, actorRole} = req.body as {
      agentId?: string;
      action?: 'add' | 'remove';
      actorName?: string;
      actorRole?: string;
    };
    const agent = ws.agents.find((a) => a.id === agentId);
    if (!agent) {
      res.status(400).json({error: 'Valid workspace member is required.'});
      return;
    }

    const now = new Date().toISOString();
    if (action === 'remove') {
      ticket.watchers = ticket.watchers.filter((id) => id !== agent.id);
      ticket.comments.push({
        id: `sys-w-${Date.now()}`,
        authorName: actorName || 'System',
        authorRole: 'system',
        visibility: 'internal',
        body: `Removed watcher ${agent.name}`,
        createdAt: now,
      });
    } else if (!ticket.watchers.includes(agent.id)) {
      ticket.watchers.push(agent.id);
      ticket.comments.push({
        id: `sys-w-${Date.now()}`,
        authorName: actorName || 'System',
        authorRole: 'system',
        visibility: 'internal',
        body: `Added watcher ${agent.name}`,
        createdAt: now,
      });
    }

    ticket.updatedAt = now;
    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Tickets',
      entityId: ticket.id,
      action: 'WATCHERS_UPDATED',
      summary: `${action === 'remove' ? 'Removed' : 'Added'} ${agent.name} as watcher on ${ticket.id}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: ticket.id});
    res.json(ticket);
  });

  app.post('/api/tickets/:id/attachments', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'edit')) return;
    const ticket = ws.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({error: 'Ticket not found.'});
      return;
    }
    const {fileName, mimeType, base64Data, actorName, actorRole} = req.body as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
      actorName?: string;
      actorRole?: string;
    };
    if (!fileName || !base64Data) {
      res.status(400).json({error: 'File name and data are required.'});
      return;
    }

    const cleanBase64 = base64Data.includes(',') ? base64Data.split(',')[1] : base64Data;
    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length > 4 * 1024 * 1024) {
      res.status(413).json({error: 'Attachment exceeds 4MB limit.'});
      return;
    }

    const safeId = `att_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const destPath = path.resolve(ATTACHMENTS_DIR, safeId);
    if (!destPath.startsWith(ATTACHMENTS_DIR + path.sep)) {
      res.status(400).json({error: 'Invalid attachment path.'});
      return;
    }
    fs.writeFileSync(destPath, buffer);
    multiStore.attachmentOwners[safeId] = ws.organization.id;

    const safeName = sanitizeFileName(fileName);
    const now = new Date().toISOString();
    const attachment: TicketAttachment = {
      id: safeId,
      fileName: safeName,
      mimeType: mimeType || 'application/octet-stream',
      sizeBytes: buffer.length,
      uploadedBy: actorName || ws.agents[0]?.name || 'Agent',
      uploadedAt: now,
    };

    ticket.attachments.push(attachment);
    ticket.comments.push({
      id: `sys-att-${Date.now()}`,
      authorName: actorName || 'System',
      authorRole: 'system',
      visibility: 'public',
      body: `Attached file "${safeName}" (${Math.max(1, Math.round(buffer.length / 1024))} KB)`,
      createdAt: now,
    });
    ticket.updatedAt = now;

    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Tickets',
      entityId: ticket.id,
      action: 'ATTACHMENT_ADDED',
      summary: `Attached ${safeName} to ${ticket.id}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: ticket.id});
    res.status(201).json(ticket);
  });

  app.get('/api/attachments/:attId', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    const attId = String(req.params.attId).replace(/[^a-zA-Z0-9_-]/g, '');
    if (!attId) {
      res.status(400).json({error: 'Invalid attachment ID.'});
      return;
    }

    let meta: TicketAttachment | undefined;
    for (const t of ws.tickets) {
      meta = t.attachments.find((a) => a.id === attId);
      if (meta) break;
    }
    if (!meta && multiStore.attachmentOwners[attId] !== ws.organization.id) {
      res.status(404).json({error: 'Attachment not found in this organization workspace.'});
      return;
    }

    const targetPath = path.resolve(ATTACHMENTS_DIR, attId);
    if (!targetPath.startsWith(ATTACHMENTS_DIR + path.sep) || !fs.existsSync(targetPath)) {
      res.status(404).json({error: 'Attachment not found.'});
      return;
    }

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${sanitizeFileName(meta?.fileName || attId)}"`,
    );
    res.type(meta?.mimeType || 'application/octet-stream');
    res.sendFile(targetPath);
  });

  app.post('/api/tickets/:id/comments', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'create')) return;
    const ticket = ws.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({error: 'Ticket not found.'});
      return;
    }
    if (!checkTicketResourceAccess(req, res, ticket)) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const requesterRole = normalizeEnterpriseRole(ctx.membership.roleId);

    const body = req.body as {
      authorName?: string;
      authorRole?: string;
      authorAvatar?: string;
      visibility?: 'public' | 'internal';
      body?: string;
    };
    if (!body.body?.trim()) {
      res.status(400).json({error: 'Comment body is required.'});
      return;
    }

    const now = new Date().toISOString();
    const isInternal = body.visibility === 'internal' && requesterRole !== 'employee';
    const comment: TicketComment = {
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      authorName: body.authorName || ctx.user.name || 'Agent',
      authorRole: requesterRole === 'employee' ? 'requester' : 'agent',
      authorAvatar: body.authorAvatar,
      visibility: isInternal ? 'internal' : 'public',
      body: body.body.trim(),
      createdAt: now,
    };

    ticket.comments.push(comment);
    if (comment.visibility === 'public' && requesterRole !== 'employee') {
      ticket.slaFirstResponseMet = true;
      ticket.slaRespondedAt = ticket.slaRespondedAt || now;
      if (ticket.status === 'open') {
        ticket.status = 'in_progress';
        ticket.lifecycleStatus = 'In Progress';
      }
    }
    ticket.slaFlag = computeStoredSlaFlag(ws, ticket);
    ticket.updatedAt = now;

    appendAudit(ws, {
      actorName: body.authorName,
      actorRole: body.authorRole,
      module: 'Tickets',
      entityId: ticket.id,
      action: comment.visibility === 'internal' ? 'INTERNAL_NOTE' : 'PUBLIC_REPLY',
      summary: `Posted ${comment.visibility} update on ${ticket.id}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: ticket.id});
    res.status(201).json(ticket);
  });

  app.post('/api/tickets/merge', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'approve')) return;
    const {targetId, sourceIds, actorName, actorRole} = req.body as {
      targetId?: string;
      sourceIds?: string[];
      actorName?: string;
      actorRole?: string;
    };

    if (!targetId || !Array.isArray(sourceIds) || sourceIds.length === 0) {
      res.status(400).json({error: 'Target ticket and source tickets are required.'});
      return;
    }

    const target = ws.tickets.find((t) => t.id === targetId);
    if (!target) {
      res.status(404).json({error: 'Target ticket not found.'});
      return;
    }

    const now = new Date().toISOString();
    const mergedLabels: string[] = [];

    for (const srcId of sourceIds) {
      if (srcId === targetId) continue;
      const src = ws.tickets.find((t) => t.id === srcId);
      if (!src || src.mergedIntoId) continue;

      mergedLabels.push(src.id);
      target.comments.push({
        id: `merge-in-${Date.now()}-${src.id}`,
        authorName: actorName || 'System',
        authorRole: 'system',
        visibility: 'internal',
        body: `Merged ${src.id}: "${src.subject}" — ${src.description}`,
        createdAt: now,
      });

      src.status = 'closed';
      src.slaFlag = 'met';
      src.mergedIntoId = target.id;
      src.updatedAt = now;
      src.comments.push({
        id: `merge-out-${Date.now()}-${src.id}`,
        authorName: actorName || 'System',
        authorRole: 'system',
        visibility: 'public',
        body: `Closed and merged into primary ticket ${target.id}.`,
        createdAt: now,
      });
    }

    if (mergedLabels.length > 0) {
      target.updatedAt = now;
      appendAudit(ws, {
        actorName,
        actorRole,
        module: 'Tickets',
        entityId: target.id,
        action: 'TICKETS_MERGED',
        summary: `Merged ${mergedLabels.join(', ')} into ${target.id}`,
      });
      saveStore();
      broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: target.id});
    }

    res.json({target, mergedCount: mergedLabels.length, tickets: ws.tickets});
  });

  // --- LIVE CHAT ---
  app.post('/api/chat/threads', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'chat', 'create')) return;
    const body = req.body as {
      participantName?: string;
      participantEmail?: string;
      department?: string;
      topic?: string;
      initialMessage?: string;
      actorName?: string;
      actorRole?: string;
    };
    if (!body.topic?.trim() || !body.initialMessage?.trim()) {
      res.status(400).json({error: 'Topic and message are required.'});
      return;
    }

    const now = new Date().toISOString();
    const thread: ChatThread = {
      id: nextPrefixedId('CHT', ws.chatThreads, 200),
      participantName: body.participantName?.trim() || 'Employee User',
      participantEmail: body.participantEmail?.trim() || 'employee@company.internal',
      department: body.department?.trim() || 'Operations',
      topic: body.topic.trim(),
      status: 'active',
      assigneeId: null,
      updatedAt: now,
      messages: [
        {
          id: `msg-${Date.now()}`,
          senderName: body.participantName?.trim() || 'Employee User',
          senderRole: 'employee',
          body: body.initialMessage.trim(),
          createdAt: now,
        },
      ],
    };

    ws.chatThreads.unshift(thread);
    appendAudit(ws, {
      actorName: body.actorName || thread.participantName,
      actorRole: body.actorRole || 'Employee',
      module: 'Live Chat',
      entityId: thread.id,
      action: 'CHAT_OPENED',
      summary: `Opened live chat ${thread.id}: ${thread.topic}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'chat:thread_created', thread});
    res.status(201).json(thread);
  });

  app.post('/api/chat/threads/:id/messages', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'chat', 'edit')) return;
    const thread = ws.chatThreads.find((t) => t.id === req.params.id);
    if (!thread) {
      res.status(404).json({error: 'Chat thread not found.'});
      return;
    }

    const body = req.body as {
      id?: string;
      senderName?: string;
      senderRole?: 'agent' | 'employee' | 'system';
      senderAvatar?: string;
      body?: string;
    };
    if (!body.body?.trim()) {
      res.status(400).json({error: 'Message body is required.'});
      return;
    }

    if (body.id && thread.messages.some((m) => m.id === body.id)) {
      res.json(thread);
      return;
    }

    const now = new Date().toISOString();
    const message: ChatMessage = {
      id: body.id || `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderName: body.senderName || 'Agent',
      senderRole: body.senderRole || 'agent',
      senderAvatar: body.senderAvatar,
      body: body.body.trim(),
      createdAt: now,
    };

    thread.messages.push(message);
    thread.updatedAt = now;
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'chat:message', threadId: thread.id, message});
    res.status(201).json(thread);
  });

  app.post('/api/chat/threads/:id/convert', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'create')) return;
    if (!enforceTicketAllowance(ws, res)) return;
    const thread = ws.chatThreads.find((t) => t.id === req.params.id);
    if (!thread) {
      res.status(404).json({error: 'Chat thread not found.'});
      return;
    }

    const {priority, kind, assigneeId, actorName, actorRole} = req.body as {
      priority?: TicketPriority;
      kind?: TicketKind;
      assigneeId?: string | null;
      actorName?: string;
      actorRole?: string;
    };

    const now = new Date().toISOString();
    const transcript = thread.messages.map((m) => `${m.senderName}: ${m.body}`).join('\n');
    const prio: TicketPriority = priority || 'medium';
    const ticket: Ticket = {
      id: nextPrefixedId('OPS', ws.tickets, 1040),
      subject: thread.topic,
      description: `Escalated from Live Chat ${thread.id}.\n\nTranscript:\n${transcript}`,
      kind: kind || 'incident',
      category: ws.categories[0] || 'General Support',
      team: ws.teams[0] || 'Core Triage',
      queue: ws.teams[0] || 'Core Triage',
      status: 'in_progress',
      priority: prio,
      department: thread.department,
      requesterName: thread.participantName,
      requesterEmail: thread.participantEmail,
      assigneeId: assigneeId ?? thread.assigneeId,
      watchers: [],
      attachments: [],
      assetId: null,
      slaDueAt: computeSlaDueAt(ws, prio),
      slaFlag: 'on_track',
      slaFirstResponseMet: true,
      createdAt: now,
      updatedAt: now,
      channel: 'Live Chat',
      comments: [],
    };
    ticket.slaFlag = computeStoredSlaFlag(ws, ticket);

    ws.tickets.unshift(ticket);
    ws.subscription.monthlyTicketsUsed += 1;
    thread.linkedTicketId = ticket.id;
    thread.status = 'resolved';
    thread.messages.push({
      id: `msg-sys-${Date.now()}`,
      senderName: actorName || 'System',
      senderRole: 'system',
      body: `Converted chat into support ticket ${ticket.id}.`,
      createdAt: now,
    });

    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Live Chat',
      entityId: thread.id,
      action: 'CHAT_CONVERTED',
      summary: `Converted live chat ${thread.id} into ticket ${ticket.id}`,
      afterValue: ticket.id,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'chat', entityId: thread.id});
    res.status(201).json({thread, ticket});
  });

  app.patch('/api/chat/threads/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'chat', 'edit')) return;
    const thread = ws.chatThreads.find((t) => t.id === req.params.id);
    if (!thread) {
      res.status(404).json({error: 'Chat thread not found.'});
      return;
    }
    const {status, assigneeId, actorName, actorRole} = req.body as {
      status?: 'active' | 'resolved';
      assigneeId?: string | null;
      actorName?: string;
      actorRole?: string;
    };
    if (status) thread.status = status;
    if (assigneeId !== undefined) thread.assigneeId = assigneeId;
    thread.updatedAt = new Date().toISOString();
    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Live Chat',
      entityId: thread.id,
      action: 'CHAT_UPDATED',
      summary: `Updated live chat ${thread.id} (${thread.status})`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'chat', entityId: thread.id});
    res.json(thread);
  });

  // --- USER INQUIRIES ---
  app.post('/api/inquiries', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'inquiries', 'create')) return;
    const body = req.body as Partial<UserInquiry>;
    if (!body.subject?.trim() || !body.message?.trim()) {
      res.status(400).json({error: 'Subject and inquiry message are required.'});
      return;
    }
    const inquiry: UserInquiry = {
      id: nextPrefixedId('INQ', ws.inquiries, 410),
      senderName: body.senderName?.trim() || 'Employee Requester',
      senderEmail: body.senderEmail?.trim() || 'requester@company.internal',
      department: body.department?.trim() || 'Operations',
      channel: body.channel || 'Web Portal',
      subject: body.subject.trim(),
      message: body.message.trim(),
      receivedAt: new Date().toISOString(),
      triageState: 'new',
    };
    ws.inquiries.unshift(inquiry);
    appendAudit(ws, {
      actorName: inquiry.senderName,
      actorRole: 'Requester',
      module: 'Inquiries',
      entityId: inquiry.id,
      action: 'INQUIRY_RECEIVED',
      summary: `Logged inquiry ${inquiry.id}: ${inquiry.subject}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'inquiries', entityId: inquiry.id});
    res.status(201).json(inquiry);
  });

  app.post('/api/inquiries/:id/reply', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'inquiries', 'edit')) return;
    const inquiry = ws.inquiries.find((i) => i.id === req.params.id);
    if (!inquiry) {
      res.status(404).json({error: 'Inquiry not found.'});
      return;
    }
    const {reply, actorName, actorRole} = req.body as {
      reply?: string;
      actorName?: string;
      actorRole?: string;
    };
    if (!reply?.trim()) {
      res.status(400).json({error: 'Reply text is required.'});
      return;
    }
    inquiry.quickReply = reply.trim();
    inquiry.repliedBy = actorName || 'Agent';
    inquiry.repliedAt = new Date().toISOString();
    inquiry.triageState = 'replied';
    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Inquiries',
      entityId: inquiry.id,
      action: 'INQUIRY_REPLIED',
      summary: `Sent direct answer on inquiry ${inquiry.id}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'inquiries', entityId: inquiry.id});
    res.json(inquiry);
  });

  app.post('/api/inquiries/:id/convert', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'create')) return;
    if (!enforceTicketAllowance(ws, res)) return;
    const inquiry = ws.inquiries.find((i) => i.id === req.params.id);
    if (!inquiry) {
      res.status(404).json({error: 'Inquiry not found.'});
      return;
    }

    const {kind, priority, assigneeId, actorName, actorRole} = req.body as {
      kind?: TicketKind;
      priority?: TicketPriority;
      assigneeId?: string | null;
      actorName?: string;
      actorRole?: string;
    };

    const now = new Date().toISOString();
    const resolvedPriority: TicketPriority = priority || 'medium';
    const newTicket: Ticket = {
      id: nextPrefixedId('OPS', ws.tickets, 1040),
      subject: inquiry.subject,
      description: inquiry.message,
      kind: kind || 'request',
      category: ws.categories[0] || 'General Support',
      team: ws.teams[0] || 'Core Triage',
      queue: ws.teams[0] || 'Core Triage',
      status: 'open',
      priority: resolvedPriority,
      department: inquiry.department,
      requesterName: inquiry.senderName,
      requesterEmail: inquiry.senderEmail,
      assigneeId: assigneeId ?? null,
      watchers: [],
      attachments: [],
      assetId: null,
      slaDueAt: computeSlaDueAt(ws, resolvedPriority),
      slaFlag: 'on_track',
      slaFirstResponseMet: false,
      createdAt: now,
      updatedAt: now,
      channel: inquiry.channel === 'Slack Bridge' ? 'Slack' : inquiry.channel === 'Email Intake' ? 'Email' : 'Portal',
      comments: [
        {
          id: `conv-${Date.now()}`,
          authorName: actorName || 'System',
          authorRole: 'system',
          visibility: 'internal',
          body: `Converted from user inquiry ${inquiry.id} (${inquiry.channel}).`,
          createdAt: now,
        },
      ],
    };
    newTicket.slaFlag = computeStoredSlaFlag(ws, newTicket);

    ws.tickets.unshift(newTicket);
    ws.subscription.monthlyTicketsUsed += 1;
    inquiry.triageState = 'converted';
    inquiry.linkedTicketId = newTicket.id;

    const todayStat = ws.dailyStats[ws.dailyStats.length - 1];
    if (todayStat) todayStat.opened += 1;

    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Inquiries',
      entityId: inquiry.id,
      action: 'INQUIRY_CONVERTED',
      summary: `Converted inquiry ${inquiry.id} to ticket ${newTicket.id}`,
      afterValue: newTicket.id,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'inquiries', entityId: inquiry.id});
    res.status(201).json({inquiry, ticket: newTicket});
  });

  app.patch('/api/inquiries/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'inquiries', 'edit')) return;
    const inquiry = ws.inquiries.find((i) => i.id === req.params.id);
    if (!inquiry) {
      res.status(404).json({error: 'Inquiry not found.'});
      return;
    }
    const {triageState, actorName, actorRole} = req.body as {
      triageState?: UserInquiry['triageState'];
      actorName?: string;
      actorRole?: string;
    };
    if (triageState) {
      const prev = inquiry.triageState;
      inquiry.triageState = triageState;
      appendAudit(ws, {
        actorName,
        actorRole,
        module: 'Inquiries',
        entityId: inquiry.id,
        action: 'INQUIRY_STATE_CHANGED',
        summary: `Updated inquiry ${inquiry.id} state from ${prev} to ${triageState}`,
        beforeValue: prev,
        afterValue: triageState,
      });
      saveStore();
      broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'inquiries', entityId: inquiry.id});
    }
    res.json(inquiry);
  });

  // --- PROBLEMS ---
  app.post('/api/problems', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'problems', 'create')) return;
    const body = req.body as Partial<ProblemRecord> & {actorName?: string; actorRole?: string};
    if (!body.title?.trim()) {
      res.status(400).json({error: 'Problem title is required.'});
      return;
    }
    const now = new Date().toISOString();
    const problem: ProblemRecord = {
      id: nextPrefixedId('PRB', ws.problems, 35),
      title: body.title.trim(),
      description: body.description?.trim() || '',
      status: body.status || 'investigating',
      priority: body.priority || 'high',
      ownerId: body.ownerId ?? null,
      rootCause: body.rootCause?.trim() || 'Pending root cause investigation.',
      workaround: body.workaround?.trim() || 'No documented workaround yet.',
      linkedTicketIds: body.linkedTicketIds || [],
      assetId: body.assetId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    ws.problems.unshift(problem);
    appendAudit(ws, {
      actorName: body.actorName,
      actorRole: body.actorRole,
      module: 'Problems',
      entityId: problem.id,
      action: 'PROBLEM_CREATED',
      summary: `Logged problem record ${problem.id}: ${problem.title}`,
      afterValue: problem.status,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'problems', entityId: problem.id});
    res.status(201).json(problem);
  });

  app.patch('/api/problems/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'problems', 'edit')) return;
    const problem = ws.problems.find((p) => p.id === req.params.id);
    if (!problem) {
      res.status(404).json({error: 'Problem not found.'});
      return;
    }
    const updates = req.body as Partial<ProblemRecord> & {actorName?: string; actorRole?: string};
    const prevStatus = problem.status;
    if (updates.title?.trim()) problem.title = updates.title.trim();
    if (updates.description !== undefined) problem.description = updates.description;
    if (updates.status) problem.status = updates.status;
    if (updates.priority) problem.priority = updates.priority;
    if (updates.ownerId !== undefined) problem.ownerId = updates.ownerId;
    if (updates.knownErrorId !== undefined) problem.knownErrorId = updates.knownErrorId;
    if (updates.rootCause !== undefined) problem.rootCause = updates.rootCause;
    if (updates.workaround !== undefined) problem.workaround = updates.workaround;
    if (Array.isArray(updates.correctiveActions)) problem.correctiveActions = updates.correctiveActions;
    if (updates.linkedTicketIds) problem.linkedTicketIds = updates.linkedTicketIds;
    if (updates.assetId !== undefined) problem.assetId = updates.assetId;
    problem.updatedAt = new Date().toISOString();

    appendAudit(ws, {
      actorName: updates.actorName,
      actorRole: updates.actorRole,
      module: 'Problems',
      entityId: problem.id,
      action: 'PROBLEM_UPDATED',
      summary: `Updated problem ${problem.id} (${problem.status})`,
      beforeValue: prevStatus,
      afterValue: problem.status,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'problems', entityId: problem.id});
    res.json(problem);
  });

  // --- CHANGES & MULTI-STAGE APPROVALS (WITH IMMUTABLE LOCKED PLAN) ---
  app.post('/api/changes', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'changes', 'create')) return;
    const body = req.body as Partial<ChangeRecord> & {actorName?: string; actorRole?: string};
    if (!body.title?.trim() || !body.implementationPlan?.trim() || !body.rollbackPlan?.trim()) {
      res.status(400).json({error: 'Title, implementation plan, and rollback plan are required.'});
      return;
    }
    const now = new Date().toISOString();
    const isStandard = body.changeType === 'standard';
    const change: ChangeRecord = {
      id: nextPrefixedId('CHG', ws.changes, 300),
      title: body.title.trim(),
      description: body.description?.trim() || '',
      implementationPlan: body.implementationPlan.trim(),
      rollbackPlan: body.rollbackPlan.trim(),
      impactAnalysis: body.impactAnalysis?.trim() || 'Reviewed service dependencies in CMDB.',
      affectedServices: Array.isArray(body.affectedServices) ? body.affectedServices : [],
      planLocked: isStandard,
      changeType: body.changeType || 'normal',
      risk: body.risk || 'medium',
      status: isStandard ? 'approved' : 'pending_approval',
      requesterName: body.requesterName || body.actorName || 'Member',
      ownerId: body.ownerId ?? null,
      approverName: isStandard ? 'Pre-Approved Standard' : undefined,
      approvalStages: isStandard
        ? [
            {
              id: `stg-${Date.now()}-1`,
              stageName: 'Pre-Approved Standard Template',
              roleRequired: 'Automated Policy',
              status: 'approved',
              decidedBy: 'Standard Change Catalog',
              decidedAt: now,
            },
          ]
        : [
            {
              id: `stg-${Date.now()}-1`,
              stageName: 'Technical Peer Review',
              roleRequired: 'Service Desk Agent',
              status: 'pending',
            },
            {
              id: `stg-${Date.now()}-2`,
              stageName: 'Change Advisory Board (CAB)',
              roleRequired: 'Change Manager',
              status: 'pending',
            },
          ],
      linkedProblemIds: Array.isArray(body.linkedProblemIds) ? body.linkedProblemIds : [],
      scheduledWindow: body.scheduledWindow?.trim() || 'Next Maintenance Window',
      assetId: body.assetId ?? null,
      createdAt: now,
      updatedAt: now,
    };
    ws.changes.unshift(change);
    if (!isStandard) {
      const cabLead = ws.agents.find((a) =>
        ['change_manager', 'it_manager', 'super_admin'].includes(normalizeEnterpriseRole(a.roleId)),
      );
      if (cabLead) {
        pushNotification(ws, {
          recipientEmail: cabLead.email,
          type: 'change_notice',
          title: `CAB Review Requested: ${change.id}`,
          message: `${change.title} (${change.risk.toUpperCase()} risk · ${change.changeType}) awaits CAB decision.`,
          entityModule: 'changes',
          entityId: change.id,
        });
      }
    }
    appendAudit(ws, {
      actorName: body.actorName,
      actorRole: body.actorRole,
      module: 'Changes',
      entityId: change.id,
      action: 'CHANGE_SUBMITTED',
      summary: `Submitted ${change.changeType} change ${change.id}: ${change.title}`,
      afterValue: change.status,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'changes', entityId: change.id});
    res.status(201).json(change);
  });

  app.patch('/api/changes/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'changes', 'edit')) return;
    const change = ws.changes.find((c) => c.id === req.params.id);
    if (!change) {
      res.status(404).json({error: 'Change request not found.'});
      return;
    }

    const updates = req.body as Partial<ChangeRecord> & {actorName?: string; actorRole?: string};
    if (
      change.planLocked &&
      ((updates.implementationPlan !== undefined &&
        updates.implementationPlan.trim() !== change.implementationPlan) ||
        (updates.rollbackPlan !== undefined &&
          updates.rollbackPlan.trim() !== change.rollbackPlan))
    ) {
      res.status(409).json({
        error: `Implementation and rollback plans on ${change.id} are locked after approval and cannot be modified.`,
      });
      return;
    }

    const prevStatus = change.status;
    if (updates.title?.trim()) change.title = updates.title.trim();
    if (updates.description !== undefined) change.description = updates.description;
    if (updates.implementationPlan?.trim()) change.implementationPlan = updates.implementationPlan.trim();
    if (updates.rollbackPlan?.trim()) change.rollbackPlan = updates.rollbackPlan.trim();
    if (updates.impactAnalysis !== undefined) change.impactAnalysis = updates.impactAnalysis;
    if (updates.postImplementationReview !== undefined) {
      change.postImplementationReview = updates.postImplementationReview;
    }
    if (Array.isArray(updates.affectedServices)) change.affectedServices = updates.affectedServices;
    if (updates.scheduledWindow) change.scheduledWindow = updates.scheduledWindow;
    if (updates.linkedProblemIds) change.linkedProblemIds = updates.linkedProblemIds;
    if (updates.status && (updates.status === 'scheduled' || updates.status === 'implemented')) {
      change.status = updates.status;
    }
    change.updatedAt = new Date().toISOString();

    appendAudit(ws, {
      actorName: updates.actorName,
      actorRole: updates.actorRole,
      module: 'Changes',
      entityId: change.id,
      action: 'CHANGE_UPDATED',
      summary: `Updated change ${change.id} (${change.status})`,
      beforeValue: prevStatus,
      afterValue: change.status,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'changes', entityId: change.id});
    res.json(change);
  });

  app.post('/api/changes/:id/stages/:stageId/decide', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'changes', 'approve')) return;
    const change = ws.changes.find((c) => c.id === req.params.id);
    if (!change) {
      res.status(404).json({error: 'Change request not found.'});
      return;
    }
    const stage = change.approvalStages.find((s) => s.id === req.params.stageId);
    if (!stage) {
      res.status(404).json({error: 'Approval stage not found.'});
      return;
    }
    const {decision, note, actorName, actorRole} = req.body as {
      decision?: 'approved' | 'rejected';
      note?: string;
      actorName?: string;
      actorRole?: string;
    };
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({error: 'Valid decision (approved or rejected) is required.'});
      return;
    }

    const now = new Date().toISOString();
    stage.status = decision;
    stage.decidedBy = actorName || 'Admin';
    stage.decidedAt = now;
    if (note?.trim()) stage.decisionNote = note.trim();

    if (decision === 'rejected') {
      change.status = 'rejected';
    } else {
      change.planLocked = true;
      const allApproved = change.approvalStages.every((s) => s.status === 'approved');
      if (allApproved) {
        change.status = 'approved';
        change.approverName = actorName || 'Admin';
      }
    }
    change.updatedAt = now;

    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Changes',
      entityId: change.id,
      action: decision === 'approved' ? 'STAGE_APPROVED' : 'STAGE_REJECTED',
      summary: `${stage.stageName} ${decision} by ${stage.decidedBy} on ${change.id}${
        change.planLocked ? ' (Plans locked)' : ''
      }`,
      afterValue: change.status,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'changes', entityId: change.id});
    res.json(change);
  });

  // --- SERVICE CATALOG BUILDER, AUDIENCE RULES & FULFILMENT TASKS ---
  app.post('/api/catalog/items', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'catalog', 'approve')) return;
    const body = req.body as Partial<CatalogItem> & {actorName?: string; actorRole?: string};
    if (!body.name?.trim()) {
      res.status(400).json({error: 'Catalog offering name is required.'});
      return;
    }
    const item: CatalogItem = {
      id: nextPrefixedId('CAT', ws.catalogItems, 10),
      name: body.name.trim(),
      category: body.category?.trim() || 'General',
      deliverySlaHours: Number(body.deliverySlaHours) || 24,
      audienceRule: body.audienceRule || 'All Employees',
      approvalStages:
        Array.isArray(body.approvalStages) && body.approvalStages.length > 0
          ? body.approvalStages
          : ['Line Manager'],
      fulfilmentTaskTemplates:
        Array.isArray(body.fulfilmentTaskTemplates) && body.fulfilmentTaskTemplates.length > 0
          ? body.fulfilmentTaskTemplates
          : ['Provision requested offering', 'Verify delivery with requester'],
      formFields: Array.isArray(body.formFields) ? body.formFields : [],
      description: body.description?.trim() || 'Standard self-service offering.',
      defaultAssigneeTeam: body.defaultAssigneeTeam?.trim() || 'Core Triage',
    };
    ws.catalogItems.push(item);
    appendAudit(ws, {
      actorName: body.actorName,
      actorRole: body.actorRole,
      module: 'Catalog',
      entityId: item.id,
      action: 'CATALOG_OFFERING_CREATED',
      summary: `Published service offering ${item.id}: ${item.name} (Audience: ${item.audienceRule})`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'catalog', entityId: item.id});
    res.status(201).json(item);
  });

  app.post('/api/catalog/requests', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'catalog', 'create')) return;
    const body = req.body as Partial<CatalogRequest> & {actorName?: string; actorRole?: string};
    const item = ws.catalogItems.find((i) => i.id === body.catalogItemId);
    if (!item) {
      res.status(400).json({error: 'Valid catalog item is required.'});
      return;
    }

    const roleId = normalizeEnterpriseRole(getRequestRole(req));
    const isAdminOrManager = ['super_admin', 'itsm_admin', 'it_manager', 'service_desk_manager'].includes(roleId);
    const dept = (body.department || '').toLowerCase();
    if (
      !isAdminOrManager &&
      item.audienceRule === 'Engineering & Infra' &&
      !dept.includes('eng') &&
      !dept.includes('infra') &&
      !dept.includes('security') &&
      !dept.includes('identity') &&
      !dept.includes('cloud')
    ) {
      res.status(403).json({
        error: `Offering "${item.name}" is restricted to ${item.audienceRule}.`,
      });
      return;
    }
    if (
      !isAdminOrManager &&
      item.audienceRule === 'Finance & Ops' &&
      !dept.includes('fin') &&
      !dept.includes('ops')
    ) {
      res.status(403).json({
        error: `Offering "${item.name}" is restricted to ${item.audienceRule}.`,
      });
      return;
    }
    if (item.audienceRule === 'Managers Only' && !isAdminOrManager && roleId !== 'approver') {
      res.status(403).json({
        error: `Offering "${item.name}" is restricted to ${item.audienceRule}.`,
      });
      return;
    }

    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const now = new Date().toISOString();
    const needsApproval = item.approvalStages.length > 0;
    const request: CatalogRequest = {
      id: nextPrefixedId('REQ', ws.catalogRequests, 810),
      catalogItemId: item.id,
      catalogItemName: item.name,
      requesterName: body.requesterName?.trim() || ctx.user.name || body.actorName || 'Internal Employee',
      requesterEmail: body.requesterEmail?.trim() || ctx.user.email || 'employee@company.internal',
      department: body.department?.trim() || 'Operations',
      formResponses: body.formResponses || {},
      justification: body.justification?.trim() || 'Standard operational fulfillment.',
      status: needsApproval ? 'submitted' : 'provisioning',
      approvalStages: item.approvalStages.map((stageName, idx) => ({
        id: `cs-${Date.now()}-${idx}`,
        stageName,
        roleRequired: 'Approver',
        status: 'pending',
      })),
      fulfilmentTasks: needsApproval
        ? []
        : item.fulfilmentTaskTemplates.map((title, idx) => ({
            id: `ft-${Date.now()}-${idx}`,
            title,
            completed: false,
          })),
      assigneeId: body.assigneeId ?? null,
      createdAt: now,
      updatedAt: now,
    };

    ws.catalogRequests.unshift(request);
    appendAudit(ws, {
      actorName: body.actorName || request.requesterName,
      actorRole: body.actorRole || 'Requester',
      module: 'Catalog',
      entityId: request.id,
      action: 'CATALOG_REQUESTED',
      summary: `Submitted catalog request ${request.id} for ${item.name}`,
      afterValue: request.status,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'catalog', entityId: request.id});
    res.status(201).json(request);
  });

  app.post('/api/catalog/requests/:id/stages/:stageId/decide', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'catalog', 'approve')) return;
    const request = ws.catalogRequests.find((r) => r.id === req.params.id);
    if (!request) {
      res.status(404).json({error: 'Catalog request not found.'});
      return;
    }
    const stage = request.approvalStages.find((s) => s.id === req.params.stageId);
    if (!stage) {
      res.status(404).json({error: 'Approval stage not found.'});
      return;
    }
    const {decision, actorName, actorRole} = req.body as {
      decision?: 'approved' | 'rejected';
      actorName?: string;
      actorRole?: string;
    };
    if (decision !== 'approved' && decision !== 'rejected') {
      res.status(400).json({error: 'Valid decision is required.'});
      return;
    }

    const now = new Date().toISOString();
    stage.status = decision;
    stage.decidedBy = actorName || 'Admin';
    stage.decidedAt = now;

    if (decision === 'rejected') {
      request.status = 'rejected';
    } else if (request.approvalStages.every((s) => s.status === 'approved')) {
      request.status = 'provisioning';
      if (request.fulfilmentTasks.length === 0) {
        const item = ws.catalogItems.find((i) => i.id === request.catalogItemId);
        const templates = item?.fulfilmentTaskTemplates || [
          'Provision requested service',
          'Confirm completion with requester',
        ];
        request.fulfilmentTasks = templates.map((title, idx) => ({
          id: `ft-${Date.now()}-${idx}`,
          title,
          completed: false,
        }));
      }
    }
    request.updatedAt = now;

    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Catalog',
      entityId: request.id,
      action: decision === 'approved' ? 'CATALOG_STAGE_APPROVED' : 'CATALOG_STAGE_REJECTED',
      summary: `${stage.stageName} ${decision} on ${request.id}${
        request.status === 'provisioning'
          ? ` — generated ${request.fulfilmentTasks.length} fulfilment tasks`
          : ''
      }`,
      afterValue: request.status,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'catalog', entityId: request.id});
    res.json(request);
  });

  app.patch('/api/catalog/requests/:id/tasks/:taskId', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'catalog', 'edit')) return;
    const request = ws.catalogRequests.find((r) => r.id === req.params.id);
    if (!request) {
      res.status(404).json({error: 'Catalog request not found.'});
      return;
    }
    const task = request.fulfilmentTasks.find((t) => t.id === req.params.taskId);
    if (!task) {
      res.status(404).json({error: 'Fulfilment task not found.'});
      return;
    }
    const {completed, actorName, actorRole} = req.body as {
      completed?: boolean;
      actorName?: string;
      actorRole?: string;
    };
    const now = new Date().toISOString();
    task.completed = typeof completed === 'boolean' ? completed : !task.completed;
    task.completedBy = task.completed ? actorName || 'Agent' : undefined;
    task.completedAt = task.completed ? now : undefined;

    if (request.fulfilmentTasks.every((t) => t.completed)) {
      request.status = 'fulfilled';
    } else if (request.status === 'fulfilled') {
      request.status = 'provisioning';
    }
    request.updatedAt = now;

    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Catalog',
      entityId: request.id,
      action: 'FULFILMENT_TASK_UPDATED',
      summary: `${task.completed ? 'Completed' : 'Reopened'} fulfilment task "${task.title}" on ${request.id}`,
      afterValue: request.status,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'catalog', entityId: request.id});
    res.json(request);
  });

  // --- KNOWLEDGE BASE (VERSIONING, APPROVALS & EXPIRATION) ---
  app.post('/api/articles', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'kb', 'create')) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const body = req.body as Partial<KnowledgeArticle> & {actorRole?: string};
    if (!body.title?.trim() || !body.content?.trim()) {
      res.status(400).json({error: 'Article title and content are required.'});
      return;
    }
    const canApproveKb = ws.permissionMatrix?.[normalizeEnterpriseRole(ctx.membership.roleId)]?.kb?.approve ?? false;
    const requestedStatus: KnowledgeArticleStatus =
      body.status === 'draft'
        ? 'draft'
        : body.status === 'approved' && canApproveKb
          ? 'approved'
          : 'pending_approval';
    const now = new Date().toISOString();
    const article: KnowledgeArticle = {
      id: nextPrefixedId('KB', ws.articles, 100),
      title: body.title.trim(),
      category: body.category?.trim() || 'General',
      tags: Array.isArray(body.tags) && body.tags.length > 0 ? body.tags : [body.category?.trim() || 'General'],
      summary: body.summary?.trim() || body.content.trim().slice(0, 120),
      content: body.content.trim(),
      status: requestedStatus,
      version: 1,
      expiresAt: body.expiresAt || undefined,
      approvedBy: requestedStatus === 'approved' ? ctx.user.name : undefined,
      approvedAt: requestedStatus === 'approved' ? now : undefined,
      updatedAt: now,
      authorName: body.authorName || ctx.user.name,
      helpfulCount: 1,
    };
    ws.articles.unshift(article);
    appendAudit(ws, {
      actorName: article.authorName,
      actorRole: body.actorRole || ctx.membership.role,
      module: 'Knowledge Base',
      entityId: article.id,
      action: 'KB_CREATED',
      summary: `Created knowledge article ${article.id} (${article.status}): ${article.title}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'kb', entityId: article.id});
    res.status(201).json(article);
  });

  app.patch('/api/articles/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'kb', 'edit')) return;
    const article = ws.articles.find((a) => a.id === req.params.id);
    if (!article) {
      res.status(404).json({error: 'Knowledge article not found.'});
      return;
    }
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const updates = req.body as Partial<KnowledgeArticle>;
    const now = new Date().toISOString();

    if (updates.status && updates.status !== article.status) {
      if (updates.status === 'approved' && !checkPermission(ws, req, res, 'kb', 'approve')) return;
      article.status = updates.status;
      if (updates.status === 'approved') {
        article.approvedBy = ctx.user.name;
        article.approvedAt = now;
      }
    }
    let contentEdited = false;
    if (updates.title?.trim() && updates.title.trim() !== article.title) {
      article.title = updates.title.trim();
      contentEdited = true;
    }
    if (updates.category?.trim()) article.category = updates.category.trim();
    if (Array.isArray(updates.tags)) article.tags = updates.tags;
    if (updates.summary?.trim()) article.summary = updates.summary.trim();
    if (updates.content?.trim() && updates.content.trim() !== article.content) {
      article.content = updates.content.trim();
      contentEdited = true;
    }
    if (updates.expiresAt !== undefined) article.expiresAt = updates.expiresAt || undefined;
    if (contentEdited) {
      article.version = (article.version || 1) + 1;
    }
    article.updatedAt = now;

    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'Knowledge Base',
      entityId: article.id,
      action: 'KB_UPDATED',
      summary: `Updated ${article.id} (v${article.version || 1} · ${article.status || 'approved'})`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'kb', entityId: article.id});
    res.json(article);
  });

  app.post('/api/articles/:id/helpful', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    const article = ws.articles.find((a) => a.id === req.params.id);
    if (!article) {
      res.status(404).json({error: 'Article not found.'});
      return;
    }
    article.helpfulCount += 1;
    saveStore();
    res.json(article);
  });

  // --- ASSETS & CMDB ---
  app.post('/api/assets', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'assets_cmdb', 'create')) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const body = req.body as Partial<AssetItem> & {actorName?: string; actorRole?: string};
    if (!body.name?.trim() || !body.serialOrTag?.trim()) {
      res.status(400).json({error: 'Asset name and serial/tag are required.'});
      return;
    }
    const cleanSerial = body.serialOrTag.trim();
    if (ws.assets.some((a) => a.serialOrTag.toLowerCase() === cleanSerial.toLowerCase())) {
      res.status(409).json({error: `Duplicate serial/tag detected: "${cleanSerial}" already exists in asset inventory.`});
      return;
    }
    const id = nextPrefixedId('AST', ws.assets, 200);
    const num = id.replace(/\D/g, '') || String(ws.assets.length + 1).padStart(4, '0');
    const now = new Date().toISOString();
    const asset: AssetItem = {
      id,
      assetCode: `ASSET-${num.padStart(4, '0')}`,
      name: body.name.trim(),
      type: body.type || 'Laptop',
      manufacturer: body.manufacturer?.trim() || undefined,
      model: body.model?.trim() || undefined,
      ownerName: body.ownerName?.trim() || 'IT Stockroom',
      assignedToEmail: body.assignedToEmail?.trim() || undefined,
      department: body.department?.trim() || 'IT Infrastructure',
      serialOrTag: cleanSerial,
      status: body.status || 'In Stock',
      location: body.location?.trim() || 'London HQ',
      environment: body.environment || 'Corporate',
      purchaseDate: body.purchaseDate || now.slice(0, 10),
      warrantyExpiry: body.warrantyExpiry || undefined,
      vendorName: body.vendorName?.trim() || undefined,
      expectedReturnAt: body.expectedReturnAt || undefined,
      lastAuditAt: now.slice(0, 10),
      maintenanceLogs: [],
      assignmentHistory: [
        {
          id: `AL-${Date.now()}`,
          action: 'assigned',
          employeeName: body.ownerName?.trim() || 'IT Stockroom',
          employeeEmail: body.assignedToEmail?.trim(),
          department: body.department?.trim() || 'IT Infrastructure',
          location: body.location?.trim() || 'London HQ',
          timestamp: now,
          actorName: body.actorName || ctx.user.name,
          note: 'Initial asset registration',
        },
      ],
    };
    ws.assets.unshift(asset);
    appendAudit(ws, {
      actorName: body.actorName || ctx.user.name,
      actorRole: body.actorRole || ctx.membership.role,
      module: 'Assets & CMDB',
      entityId: asset.id,
      action: 'ASSET_REGISTERED',
      summary: `Registered ${asset.type} ${asset.assetCode}: ${asset.name} (${asset.serialOrTag})`,
      afterValue: asset.status,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'assets_cmdb', entityId: asset.id});
    res.status(201).json(asset);
  });

  app.patch('/api/assets/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'assets_cmdb', 'edit')) return;
    const asset = ws.assets.find((a) => a.id === req.params.id);
    if (!asset) {
      res.status(404).json({error: 'Asset not found.'});
      return;
    }
    const updates = req.body as Partial<AssetItem> & {actorName?: string; actorRole?: string};
    if (updates.serialOrTag?.trim() && updates.serialOrTag.trim().toLowerCase() !== asset.serialOrTag.toLowerCase()) {
      const dup = ws.assets.some(
        (a) => a.id !== asset.id && a.serialOrTag.toLowerCase() === updates.serialOrTag!.trim().toLowerCase(),
      );
      if (dup) {
        res.status(409).json({error: `Serial number "${updates.serialOrTag.trim()}" belongs to another asset.`});
        return;
      }
      asset.serialOrTag = updates.serialOrTag.trim();
    }
    const prev = asset.status;
    if (updates.name?.trim()) asset.name = updates.name.trim();
    if (updates.type) asset.type = updates.type;
    if (updates.manufacturer !== undefined) asset.manufacturer = updates.manufacturer;
    if (updates.model !== undefined) asset.model = updates.model;
    if (updates.status) asset.status = updates.status;
    if (updates.ownerName !== undefined) asset.ownerName = updates.ownerName;
    if (updates.assignedToEmail !== undefined) asset.assignedToEmail = updates.assignedToEmail;
    if (updates.department) asset.department = updates.department;
    if (updates.location) asset.location = updates.location;
    if (updates.warrantyExpiry !== undefined) asset.warrantyExpiry = updates.warrantyExpiry;
    if (updates.vendorName !== undefined) asset.vendorName = updates.vendorName;
    if (updates.expectedReturnAt !== undefined) asset.expectedReturnAt = updates.expectedReturnAt;

    appendAudit(ws, {
      actorName: updates.actorName,
      actorRole: updates.actorRole,
      module: 'Assets & CMDB',
      entityId: asset.id,
      action: 'ASSET_UPDATED',
      summary: `Updated ${asset.assetCode || asset.id} (${asset.name}) lifecycle from ${prev} to ${asset.status}`,
      beforeValue: prev,
      afterValue: asset.status,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'assets_cmdb', entityId: asset.id});
    res.json(asset);
  });

  app.post('/api/assets/:id/transfer', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'assets_cmdb', 'edit')) return;
    const asset = ws.assets.find((a) => a.id === req.params.id);
    if (!asset) {
      res.status(404).json({error: 'Asset not found.'});
      return;
    }
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {employeeName, employeeEmail, department, location, expectedReturnAt, note} = req.body as {
      employeeName?: string;
      employeeEmail?: string;
      department?: string;
      location?: string;
      expectedReturnAt?: string;
      note?: string;
    };
    if (!employeeName?.trim()) {
      res.status(400).json({error: 'Target employee name is required for transfer.'});
      return;
    }
    const now = new Date().toISOString();
    asset.ownerName = employeeName.trim();
    asset.assignedToEmail = employeeEmail?.trim() || undefined;
    if (department?.trim()) asset.department = department.trim();
    if (location?.trim()) asset.location = location.trim();
    asset.expectedReturnAt = expectedReturnAt || undefined;
    asset.status = 'Assigned';
    asset.assignmentHistory = asset.assignmentHistory || [];
    const logEntry: AssetAssignmentLog = {
      id: `AL-${Date.now()}`,
      action: 'transferred',
      employeeName: asset.ownerName,
      employeeEmail: asset.assignedToEmail,
      department: asset.department,
      location: asset.location,
      timestamp: now,
      actorName: ctx.user.name,
      note: note?.trim(),
    };
    asset.assignmentHistory.unshift(logEntry);
    if (asset.assignedToEmail) {
      pushNotification(ws, {
        recipientEmail: asset.assignedToEmail,
        type: 'asset_alert',
        title: `Asset Assigned: ${asset.assetCode || asset.id}`,
        message: `${asset.name} (${asset.serialOrTag}) has been assigned to you.`,
        entityModule: 'assets_cmdb',
        entityId: asset.id,
      });
    }
    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'Assets & CMDB',
      entityId: asset.id,
      action: 'ASSET_TRANSFERRED',
      summary: `Transferred ${asset.assetCode || asset.id} to ${asset.ownerName} (${asset.department})`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'assets_cmdb', entityId: asset.id});
    res.json(asset);
  });

  app.post('/api/assets/:id/return', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'assets_cmdb', 'edit')) return;
    const asset = ws.assets.find((a) => a.id === req.params.id);
    if (!asset) {
      res.status(404).json({error: 'Asset not found.'});
      return;
    }
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {note, location} = req.body as {note?: string; location?: string};
    const now = new Date().toISOString();
    const prevOwner = asset.ownerName;
    asset.ownerName = 'IT Stockroom';
    asset.assignedToEmail = undefined;
    asset.expectedReturnAt = undefined;
    asset.status = 'In Stock';
    if (location?.trim()) asset.location = location.trim();
    asset.assignmentHistory = asset.assignmentHistory || [];
    asset.assignmentHistory.unshift({
      id: `AL-${Date.now()}`,
      action: 'returned',
      employeeName: prevOwner,
      department: asset.department,
      location: asset.location,
      timestamp: now,
      actorName: ctx.user.name,
      note: note?.trim() || 'Returned to stockroom',
    });
    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'Assets & CMDB',
      entityId: asset.id,
      action: 'ASSET_RETURNED',
      summary: `Returned ${asset.assetCode || asset.id} from ${prevOwner} to IT Stockroom`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'assets_cmdb', entityId: asset.id});
    res.json(asset);
  });

  app.post('/api/assets/:id/maintenance', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'assets_cmdb', 'edit')) return;
    const asset = ws.assets.find((a) => a.id === req.params.id);
    if (!asset) {
      res.status(404).json({error: 'Asset not found.'});
      return;
    }
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {summary, costUsd, setMaintenanceStatus} = req.body as {
      summary?: string;
      costUsd?: number;
      setMaintenanceStatus?: boolean;
    };
    if (!summary?.trim()) {
      res.status(400).json({error: 'Maintenance summary is required.'});
      return;
    }
    const now = new Date().toISOString();
    const log: AssetMaintenanceLog = {
      id: `MNT-${Date.now()}`,
      date: now.slice(0, 10),
      summary: summary.trim(),
      performedBy: ctx.user.name,
      costUsd: typeof costUsd === 'number' && costUsd >= 0 ? costUsd : undefined,
    };
    asset.maintenanceLogs = asset.maintenanceLogs || [];
    asset.maintenanceLogs.unshift(log);
    if (setMaintenanceStatus) asset.status = 'Maintenance';
    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'Assets & CMDB',
      entityId: asset.id,
      action: 'ASSET_MAINTENANCE_LOGGED',
      summary: `Logged maintenance on ${asset.assetCode || asset.id}: ${log.summary}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'assets_cmdb', entityId: asset.id});
    res.json(asset);
  });

  app.post('/api/assets/:id/audit', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'assets_cmdb', 'edit')) return;
    const asset = ws.assets.find((a) => a.id === req.params.id);
    if (!asset) {
      res.status(404).json({error: 'Asset not found.'});
      return;
    }
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {note} = req.body as {note?: string};
    const now = new Date().toISOString();
    asset.lastAuditAt = now.slice(0, 10);
    asset.assignmentHistory = asset.assignmentHistory || [];
    asset.assignmentHistory.unshift({
      id: `AL-${Date.now()}`,
      action: 'audit',
      employeeName: asset.ownerName,
      department: asset.department,
      location: asset.location,
      timestamp: now,
      actorName: ctx.user.name,
      note: note?.trim() || 'Physical QR inventory verification',
    });
    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'Assets & CMDB',
      entityId: asset.id,
      action: 'ASSET_AUDITED',
      summary: `Verified ${asset.assetCode || asset.id} inventory audit at ${asset.location}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'assets_cmdb', entityId: asset.id});
    res.json(asset);
  });

  app.post('/api/cmdb/relations', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'assets_cmdb', 'edit')) return;
    const body = req.body as Partial<CmdbRelation> & {actorName?: string; actorRole?: string};
    if (!body.sourceAssetId || !body.targetAssetId || body.sourceAssetId === body.targetAssetId) {
      res.status(400).json({error: 'Distinct source and target assets are required.'});
      return;
    }
    const rel: CmdbRelation = {
      id: `rel-${Date.now()}`,
      sourceAssetId: body.sourceAssetId,
      targetAssetId: body.targetAssetId,
      relationType: body.relationType || 'depends_on',
    };
    ws.cmdbRelations.push(rel);
    appendAudit(ws, {
      actorName: body.actorName,
      actorRole: body.actorRole,
      module: 'CMDB',
      entityId: rel.sourceAssetId,
      action: 'CMDB_RELATION_ADDED',
      summary: `Mapped ${rel.sourceAssetId} (${rel.relationType.replace('_', ' ')}) ${rel.targetAssetId}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'assets_cmdb', entityId: rel.id});
    res.status(201).json(rel);
  });

  app.delete('/api/cmdb/relations/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'assets_cmdb', 'edit')) return;
    const idx = ws.cmdbRelations.findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'CMDB relation not found.'});
      return;
    }
    const [removed] = ws.cmdbRelations.splice(idx, 1);
    appendAudit(ws, {
      actorName: String(req.headers['x-opsly-actor'] || 'Admin'),
      actorRole: getRequestRole(req),
      module: 'CMDB',
      entityId: removed.sourceAssetId,
      action: 'CMDB_RELATION_REMOVED',
      summary: `Removed dependency ${removed.sourceAssetId} -> ${removed.targetAssetId}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'assets_cmdb', entityId: removed.id});
    res.json({ok: true});
  });

  // --- SLA POLICIES, BUSINESS CALENDARS, HOLIDAYS & PERMISSION MATRIX ---
  const handleUpdateSlaPolicy = (req: express.Request, res: express.Response) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'governance', 'edit')) return;
    const policy = ws.slaPolicies.find((p) => p.id === req.params.id);
    if (!policy) {
      res.status(404).json({error: 'SLA policy not found.'});
      return;
    }
    const updates = req.body as {
      firstResponseMinutes?: number;
      resolutionMinutes?: number;
      workingHoursOnly?: boolean;
      businessCalendar?: string;
      calendarId?: string;
      timezone?: string;
      warningThresholdPct?: number;
      escalationTargetTeam?: string;
      pauseOnPending?: boolean;
      actorName?: string;
      actorRole?: string;
    };
    if (typeof updates.firstResponseMinutes === 'number' && updates.firstResponseMinutes > 0) {
      policy.firstResponseMinutes = updates.firstResponseMinutes;
    }
    if (typeof updates.resolutionMinutes === 'number' && updates.resolutionMinutes > 0) {
      policy.resolutionMinutes = updates.resolutionMinutes;
    }
    if (typeof updates.workingHoursOnly === 'boolean') {
      policy.workingHoursOnly = updates.workingHoursOnly;
      policy.businessCalendar = updates.workingHoursOnly
        ? 'Mon-Fri 08:00-18:00 UTC'
        : '24/7 Incident Coverage';
    }
    if (updates.calendarId?.trim()) {
      policy.calendarId = updates.calendarId.trim();
      const cal = (ws.businessCalendars || []).find((c) => c.id === policy.calendarId);
      if (cal) {
        policy.businessCalendar = cal.name;
        policy.timezone = cal.timezone;
      }
    }
    if (updates.businessCalendar?.trim()) {
      policy.businessCalendar = updates.businessCalendar.trim();
    }
    if (updates.timezone?.trim()) policy.timezone = updates.timezone.trim();
    if (typeof updates.warningThresholdPct === 'number') {
      policy.warningThresholdPct = Math.min(99, Math.max(10, updates.warningThresholdPct));
    }
    if (updates.escalationTargetTeam !== undefined) {
      policy.escalationTargetTeam = updates.escalationTargetTeam;
    }
    if (typeof updates.pauseOnPending === 'boolean') {
      policy.pauseOnPending = updates.pauseOnPending;
    }

    appendAudit(ws, {
      actorName: updates.actorName,
      actorRole: updates.actorRole,
      module: 'SLA Policies',
      entityId: policy.id,
      action: 'SLA_POLICY_UPDATED',
      summary: `Updated ${policy.priority} SLA (${policy.firstResponseMinutes}m resp / ${policy.resolutionMinutes}m res)`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'sla', entityId: policy.id});
    res.json(policy);
  };

  app.patch('/api/sla-policies/:id', handleUpdateSlaPolicy);
  app.patch('/api/sla/policies/:id', handleUpdateSlaPolicy);

  app.post('/api/sla/calendars', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'governance', 'edit')) return;
    const body = req.body as Partial<BusinessCalendar>;
    if (!body.name?.trim()) {
      res.status(400).json({error: 'Business calendar name is required.'});
      return;
    }
    ws.businessCalendars = ws.businessCalendars || [];
    const cal: BusinessCalendar = {
      id: nextPrefixedId('CAL', ws.businessCalendars, 10),
      name: body.name.trim(),
      timezone: body.timezone?.trim() || 'UTC',
      workdays: Array.isArray(body.workdays) && body.workdays.length > 0 ? body.workdays : [1, 2, 3, 4, 5],
      startHour: typeof body.startHour === 'number' ? body.startHour : 8,
      endHour: typeof body.endHour === 'number' ? body.endHour : 18,
      holidays: Array.isArray(body.holidays) ? body.holidays : [],
    };
    ws.businessCalendars.push(cal);
    appendAudit(ws, {
      module: 'SLA Engine',
      entityId: cal.id,
      action: 'CALENDAR_CREATED',
      summary: `Added SLA business calendar "${cal.name}" (${cal.timezone})`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'sla', entityId: cal.id});
    res.status(201).json(cal);
  });

  app.post('/api/sla/calendars/:id/holidays', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'governance', 'edit')) return;
    const cal = (ws.businessCalendars || []).find((c) => c.id === req.params.id);
    if (!cal) {
      res.status(404).json({error: 'Business calendar not found.'});
      return;
    }
    const {date, name} = req.body as {date?: string; name?: string};
    if (!date || !name?.trim()) {
      res.status(400).json({error: 'Holiday date (YYYY-MM-DD) and name are required.'});
      return;
    }
    const holiday = {
      id: `HOL-${Date.now()}`,
      date: date.slice(0, 10),
      name: name.trim(),
    };
    cal.holidays.push(holiday);
    appendAudit(ws, {
      module: 'SLA Engine',
      entityId: cal.id,
      action: 'HOLIDAY_ADDED',
      summary: `Added holiday "${holiday.name}" (${holiday.date}) to ${cal.name}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'sla', entityId: cal.id});
    res.status(201).json(cal);
  });

  app.delete('/api/sla/calendars/:id/holidays/:holId', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'governance', 'edit')) return;
    const cal = (ws.businessCalendars || []).find((c) => c.id === req.params.id);
    if (!cal) {
      res.status(404).json({error: 'Business calendar not found.'});
      return;
    }
    cal.holidays = cal.holidays.filter((h) => h.id !== req.params.holId);
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'sla', entityId: cal.id});
    res.json(cal);
  });

  app.patch('/api/permissions', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'governance', 'approve')) return;
    const {roleId, pageKey, action, value, actorName, actorRole} = req.body as {
      roleId?: RoleId;
      pageKey?: PageKey;
      action?: PermissionAction;
      value?: boolean;
      actorName?: string;
      actorRole?: string;
    };
    if (!roleId || !pageKey || !action || typeof value !== 'boolean') {
      res.status(400).json({error: 'Invalid permission matrix update payload.'});
      return;
    }
    const normRole = normalizeEnterpriseRole(roleId);
    if (normRole === 'super_admin' && pageKey === 'governance' && (action === 'view' || action === 'approve') && !value) {
      res.status(400).json({error: 'Cannot lock Super Administrator out of Governance administration.'});
      return;
    }

    if (!ws.permissionMatrix[roleId]) {
      ws.permissionMatrix[roleId] = {...ws.permissionMatrix[normRole]};
    }
    const prev = ws.permissionMatrix[roleId]?.[pageKey]?.[action] ?? false;
    ws.permissionMatrix[roleId][pageKey][action] = value;

    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Permission Matrix',
      entityId: `${roleId}:${pageKey}`,
      action: 'PERMISSION_TOGGLED',
      summary: `Set ${roleId} -> ${pageKey}.${action} to ${value ? 'Allowed' : 'Denied'}`,
      beforeValue: String(prev),
      afterValue: String(value),
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'governance', entityId: `${roleId}:${pageKey}`});
    res.json(ws.permissionMatrix);
  });

  // --- AI IT SUPPORT ASSISTANT (GEMINI RAG WITH STRICT SECURITY GUARDRAILS) ---
  app.post('/api/ai/chat', async (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'ai_assistant', 'create')) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {message, history, language} = req.body as {
      message?: string;
      history?: Array<{role: 'user' | 'assistant'; text: string}>;
      language?: 'en' | 'ar';
    };
    if (!message?.trim()) {
      res.status(400).json({error: 'Please enter a support question or issue description.'});
      return;
    }
    const cleanMsg = message.trim().slice(0, 2000);
    const approvedArticles = selectApprovedKnowledgeArticles(ws.articles, cleanMsg, 5);
    const accessibleTickets = ws.tickets.filter((t) =>
      canAccessTicket(ctx.membership.roleId, ctx.user.email, ctx.membership.agentId, ctx.membership.team, t),
    );

    try {
      const result = await runItSupportAssistantRag({
        message: cleanMsg,
        history: Array.isArray(history) ? history : [],
        language: language === 'ar' ? 'ar' : 'en',
        orgName: ws.organization.name,
        requesterName: ctx.user.name,
        approvedArticles,
        accessibleTickets,
        categories: ws.categories,
      });

      const citedArticles = approvedArticles
        .filter((a) => result.citedArticleIds.includes(a.id))
        .map((a) => ({id: a.id, title: a.title, category: a.category}));

      ws.aiLogs = ws.aiLogs || [];
      const logEntry: AiActivityLog = {
        id: `AIL-${Date.now()}`,
        userEmail: ctx.user.email,
        userName: ctx.user.name,
        action: cleanMsg.toLowerCase().includes('status') || cleanMsg.match(/ops-|inc-|req-/i) ? 'ticket_lookup' : 'rag_query',
        summary: `Query "${cleanMsg.slice(0, 72)}" -> cited ${citedArticles.length} approved KB articles`,
        timestamp: new Date().toISOString(),
      };
      ws.aiLogs.unshift(logEntry);
      ws.aiLogs = ws.aiLogs.slice(0, 200);
      saveStore();

      res.json({
        ...result,
        citedArticles,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI Support Assistant is currently unavailable.';
      const status = msg.includes('not configured') ? 503 : 500;
      res.status(status).json({error: msg});
    }
  });

  app.post('/api/ai/confirm-ticket', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'ai_assistant', 'create')) return;
    if (!enforceTicketAllowance(ws, res)) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {
      title,
      summary,
      category,
      priority,
      impact,
      urgency,
      confirmed,
    } = req.body as {
      title?: string;
      summary?: string;
      category?: string;
      priority?: TicketPriority;
      impact?: TicketImpact;
      urgency?: TicketUrgency;
      confirmed?: boolean;
    };
    if (confirmed !== true) {
      res.status(400).json({error: 'Explicit user confirmation is required before creating an incident.'});
      return;
    }
    if (!title?.trim()) {
      res.status(400).json({error: 'Incident title is required.'});
      return;
    }

    const now = new Date().toISOString();
    const resolvedImpact: TicketImpact = impact || 'user';
    const resolvedUrgency: TicketUrgency = urgency || priority || 'medium';
    const resolvedPrio: TicketPriority = priority || calculateItilPriority(resolvedImpact, resolvedUrgency);
    const id = nextPrefixedId('OPS', ws.tickets, 1040);
    const ticketNumber = `INC-${id.replace(/\D/g, '')}`;
    const deadlines = computeTicketDeadlines(ws, resolvedPrio);
    const targetTeam =
      category?.toLowerCase().includes('network') || category?.toLowerCase().includes('vpn')
        ? 'Network & Cloud'
        : category?.toLowerCase().includes('identity')
          ? 'Identity & Access'
          : ws.teams[0] || 'Core Triage';

    const ticket: Ticket = {
      id,
      ticketNumber,
      subject: title.trim(),
      description: summary?.trim() || title.trim(),
      kind: 'incident',
      category: category?.trim() || ws.categories[0] || 'General Support',
      team: targetTeam,
      queue: targetTeam,
      status: 'open',
      lifecycleStatus: 'New',
      priority: resolvedPrio,
      impact: resolvedImpact,
      urgency: resolvedUrgency,
      department: ctx.membership.team || 'Operations',
      requesterName: ctx.user.name,
      requesterEmail: ctx.user.email,
      assigneeId: null,
      watchers: [],
      attachments: [],
      assetId: null,
      linkedIncidentIds: [],
      slaResponseDueAt: deadlines.responseDueAt,
      slaDueAt: deadlines.resolutionDueAt,
      slaFlag: 'on_track',
      slaPausedMinutes: 0,
      slaFirstResponseMet: false,
      createdAt: now,
      updatedAt: now,
      channel: 'AI Assistant',
      comments: [
        {
          id: `c-ai-${Date.now()}`,
          authorName: 'IT Support Assistant',
          authorRole: 'system',
          visibility: 'internal',
          body: `AI Troubleshooting Handoff Summary:\n${summary?.trim() || title.trim()}`,
          createdAt: now,
        },
      ],
      history: [
        {
          id: `TH-${Date.now()}`,
          timestamp: now,
          actorName: ctx.user.name,
          field: 'created',
          newValue: `${ticketNumber} via AI Assistant`,
        },
      ],
    };
    ticket.slaFlag = computeStoredSlaFlag(ws, ticket);
    ws.tickets.unshift(ticket);
    ws.subscription.monthlyTicketsUsed += 1;

    ws.aiLogs = ws.aiLogs || [];
    ws.aiLogs.unshift({
      id: `AIL-${Date.now()}`,
      userEmail: ctx.user.email,
      userName: ctx.user.name,
      action: 'incident_confirmed_create',
      summary: `User confirmed incident creation ${ticket.ticketNumber}: ${ticket.subject}`,
      timestamp: now,
    });
    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'AI Assistant',
      entityId: ticket.id,
      action: 'AI_INCIDENT_CONFIRMED',
      summary: `Created ${ticket.ticketNumber} from IT Support Assistant after user confirmation`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: ticket.id});
    res.status(201).json(ticket);
  });

  app.post('/api/ai/escalate', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'ai_assistant', 'create')) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {topic, summary} = req.body as {topic?: string; summary?: string};
    const now = new Date().toISOString();
    const thread: ChatThread = {
      id: nextPrefixedId('CHT', ws.chatThreads, 200),
      participantName: ctx.user.name,
      participantEmail: ctx.user.email,
      department: ctx.membership.team || 'Operations',
      topic: topic?.trim() || 'AI Escalated Support Session',
      status: 'active',
      assigneeId: null,
      updatedAt: now,
      messages: [
        {
          id: `msg-${Date.now()}`,
          senderName: 'IT Support Assistant',
          senderRole: 'system',
          body: `Conversation escalated to human service desk agent.\n\nSummary:\n${summary?.trim() || 'User requested human agent assistance.'}`,
          createdAt: now,
        },
      ],
    };
    ws.chatThreads.unshift(thread);
    ws.aiLogs = ws.aiLogs || [];
    ws.aiLogs.unshift({
      id: `AIL-${Date.now()}`,
      userEmail: ctx.user.email,
      userName: ctx.user.name,
      action: 'human_escalation',
      summary: `Escalated AI session to Live Chat ${thread.id}`,
      timestamp: now,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'chat:thread_created', thread});
    res.status(201).json(thread);
  });

  app.post('/api/ai/feedback', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {helpful, messagePreview} = req.body as {helpful?: boolean; messagePreview?: string};
    ws.aiLogs = ws.aiLogs || [];
    ws.aiLogs.unshift({
      id: `AIL-${Date.now()}`,
      userEmail: ctx.user.email,
      userName: ctx.user.name,
      action: 'feedback',
      summary: `Marked AI response as ${helpful ? 'Helpful' : 'Not Helpful'}: ${(messagePreview || '').slice(0, 60)}`,
      timestamp: new Date().toISOString(),
    });
    saveStore();
    res.json({ok: true});
  });

  // --- NOTIFICATIONS, USER PROFILE & ENTERPRISE ADMINISTRATION ---
  app.post('/api/notifications/:id/read', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    const n = (ws.notifications || []).find((item) => item.id === req.params.id);
    if (n) {
      n.read = true;
      saveStore();
    }
    res.json({ok: true});
  });

  app.post('/api/notifications/read-all', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const emailLower = ctx.user.email.toLowerCase();
    for (const n of ws.notifications || []) {
      if (!n.recipientEmail || n.recipientEmail.toLowerCase() === emailLower) {
        n.read = true;
      }
    }
    saveStore();
    res.json({ok: true});
  });

  app.patch('/api/profile', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {name, jobTitle, department, location, phone} = req.body as {
      name?: string;
      jobTitle?: string;
      department?: string;
      location?: string;
      phone?: string;
    };
    if (name?.trim()) {
      ctx.user.name = name.trim();
    }
    const agent = ws.agents.find((a) => a.email.toLowerCase() === ctx.user.email.toLowerCase());
    if (agent) {
      if (name?.trim()) agent.name = name.trim();
      if (jobTitle !== undefined) agent.jobTitle = jobTitle.trim();
      if (department !== undefined) agent.department = department.trim();
      if (location !== undefined) agent.location = location.trim();
      if (phone !== undefined) agent.phone = phone.trim();
    }
    saveStore();
    res.json({user: serializeAuthUser(ctx.user), agent});
  });

  app.patch('/api/admin/org', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'edit')) return;
    const {name, timezone, defaultLanguage} = req.body as {
      name?: string;
      timezone?: string;
      defaultLanguage?: 'en' | 'ar';
    };
    if (name?.trim()) ws.organization.name = name.trim();
    if (timezone?.trim()) ws.organization.timezone = timezone.trim();
    if (defaultLanguage === 'en' || defaultLanguage === 'ar') {
      ws.organization.defaultLanguage = defaultLanguage;
    }
    appendAudit(ws, {
      module: 'System Admin',
      entityId: ws.organization.id,
      action: 'ORG_SETTINGS_UPDATED',
      summary: `Updated organization settings (${ws.organization.name} · ${ws.organization.timezone || 'UTC'})`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'admin'});
    res.json(ws.organization);
  });

  app.patch('/api/admin/agents/:id/role', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'approve')) return;
    const agent = ws.agents.find((a) => a.id === req.params.id);
    if (!agent) {
      res.status(404).json({error: 'Workspace member not found.'});
      return;
    }
    const {roleId, team, department, location} = req.body as {
      roleId?: RoleId;
      team?: string;
      department?: string;
      location?: string;
    };
    if (roleId) {
      const nextRole = normalizeRoleId(roleId);
      const nextSeat = roleConsumesSeat(nextRole);
      if (nextSeat && !agent.activeSeat && !enforceSeatAllowance(ws, res)) return;
      agent.roleId = nextRole;
      agent.role = normalizeRoleDisplay(nextRole);
      agent.activeSeat = nextSeat;
    }
    if (team?.trim()) agent.team = team.trim();
    if (department?.trim()) agent.department = department.trim();
    if (location?.trim()) agent.location = location.trim();

    appendAudit(ws, {
      module: 'System Admin',
      entityId: agent.id,
      action: 'MEMBER_ROLE_UPDATED',
      summary: `Assigned ${agent.name} role "${agent.role}" (${agent.team})`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'team', entityId: agent.id});
    res.json(agent);
  });

  app.post('/api/admin/departments', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'create')) return;
    const body = req.body as Partial<DepartmentRecord>;
    if (!body.name?.trim()) {
      res.status(400).json({error: 'Department name is required.'});
      return;
    }
    ws.departments = ws.departments || [];
    const dept: DepartmentRecord = {
      id: nextPrefixedId('DEP', ws.departments, 10),
      name: body.name.trim(),
      managerName: body.managerName?.trim() || 'IT Manager',
      costCenter: body.costCenter?.trim() || 'CC-1000',
      location: body.location?.trim() || 'HQ',
    };
    ws.departments.push(dept);
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'admin'});
    res.status(201).json(dept);
  });

  app.post('/api/admin/locations', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'create')) return;
    const body = req.body as Partial<LocationRecord>;
    if (!body.name?.trim()) {
      res.status(400).json({error: 'Location name is required.'});
      return;
    }
    ws.locations = ws.locations || [];
    const loc: LocationRecord = {
      id: nextPrefixedId('LOC', ws.locations, 10),
      name: body.name.trim(),
      city: body.city?.trim() || 'London',
      country: body.country?.trim() || 'United Kingdom',
      timezone: body.timezone?.trim() || 'UTC',
    };
    ws.locations.push(loc);
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'admin'});
    res.status(201).json(loc);
  });

  app.post('/api/admin/support-groups', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'create')) return;
    const body = req.body as Partial<SupportGroupRecord>;
    if (!body.name?.trim()) {
      res.status(400).json({error: 'Support group name is required.'});
      return;
    }
    ws.supportGroups = ws.supportGroups || [];
    const group: SupportGroupRecord = {
      id: nextPrefixedId('GRP', ws.supportGroups, 10),
      name: body.name.trim(),
      leadName: body.leadName?.trim() || 'Service Desk Lead',
      email: body.email?.trim() || `${body.name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}@opslydesk.internal`,
      memberIds: Array.isArray(body.memberIds) ? body.memberIds : [],
    };
    ws.supportGroups.push(group);
    if (!ws.teams.includes(group.name)) ws.teams.push(group.name);
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'admin'});
    res.status(201).json(group);
  });

  app.post('/api/admin/vendors', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'create')) return;
    const body = req.body as Partial<VendorRecord>;
    if (!body.name?.trim()) {
      res.status(400).json({error: 'Vendor name is required.'});
      return;
    }
    ws.vendors = ws.vendors || [];
    const vendor: VendorRecord = {
      id: nextPrefixedId('VND', ws.vendors, 10),
      name: body.name.trim(),
      contactEmail: body.contactEmail?.trim() || 'support@vendor.example',
      supportPhone: body.supportPhone?.trim() || '+1 800 555 0100',
      contractNumber: body.contractNumber?.trim() || undefined,
      contractRenewalDate: body.contractRenewalDate || undefined,
    };
    ws.vendors.push(vendor);
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'admin'});
    res.status(201).json(vendor);
  });

  app.post('/api/admin/users', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'create')) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const {name, email, password, roleId, team, department, location, jobTitle} = req.body as {
      name?: string;
      email?: string;
      password?: string;
      roleId?: RoleId;
      team?: string;
      department?: string;
      location?: string;
      jobTitle?: string;
    };
    const cleanName = name?.trim() || '';
    const cleanEmail = email?.trim().toLowerCase() || '';
    if (!cleanName || !cleanEmail || !cleanEmail.includes('@')) {
      res.status(400).json({error: 'Full name and a valid work email address are required.'});
      return;
    }
    if (ws.agents.some((a) => a.email.toLowerCase() === cleanEmail)) {
      res.status(409).json({error: 'A workspace member with this email already exists.'});
      return;
    }

    const normalizedRole = normalizeRoleId(roleId || 'employee');
    const consumesSeat = roleConsumesSeat(normalizedRole);
    if (consumesSeat && !enforceSeatAllowance(ws, res)) return;

    if (password && password.length < 8) {
      res.status(400).json({error: 'Initial password must be at least 8 characters.'});
      return;
    }

    let userAccount = multiStore.users.find((u) => u.email.toLowerCase() === cleanEmail);
    if (!userAccount && password) {
      userAccount = {
        id: `usr-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        name: cleanName,
        email: cleanEmail,
        passwordHash: hashPassword(password),
        authProviders: ['password'],
        createdAt: new Date().toISOString(),
      };
      multiStore.users.push(userAccount);
    }

    const member: Agent = {
      id: nextPrefixedId('ag', ws.agents, 100),
      name: cleanName,
      role: normalizeRoleDisplay(normalizedRole),
      roleId: normalizedRole,
      email: cleanEmail,
      team: team?.trim() || (normalizedRole === 'employee' ? 'End Users' : ws.teams[0] || 'Core Triage'),
      department: department?.trim() || (normalizedRole === 'employee' ? 'Operations' : 'IT Operations'),
      location: location?.trim() || ws.locations?.[0]?.name || 'HQ',
      jobTitle: jobTitle?.trim() || normalizeRoleDisplay(normalizedRole),
      avatar: '/src/assets/images/avatar_priya_patel_1796453542116.jpg',
      activeSeat: consumesSeat,
    };

    ws.agents.push(member);
    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'System Admin',
      entityId: member.id,
      action: 'USER_PROVISIONED',
      summary: `Provisioned ${member.name} (${member.email}) as ${member.role}${password ? ' with active credentials' : ''}`,
    });
    pushNotification(ws, {
      recipientEmail: member.email,
      type: 'system',
      title: `Welcome to ${ws.organization.name}`,
      message: `Your ${member.role} account has been provisioned by ${ctx.user.name}.`,
      entityModule: normalizedRole === 'employee' ? 'portal' : 'overview',
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'admin', entityId: member.id});
    res.status(201).json(member);
  });

  app.delete('/api/admin/agents/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'approve')) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const idx = ws.agents.findIndex((a) => a.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Workspace member not found.'});
      return;
    }
    const target = ws.agents[idx];
    if (target.email.toLowerCase() === ctx.user.email.toLowerCase()) {
      res.status(400).json({error: 'You cannot remove your own active administrator account.'});
      return;
    }
    const superAdminCount = ws.agents.filter(
      (a) => normalizeEnterpriseRole(a.roleId) === 'super_admin',
    ).length;
    if (normalizeEnterpriseRole(target.roleId) === 'super_admin' && superAdminCount <= 1) {
      res.status(400).json({error: 'Cannot remove the last Super Administrator from the organization.'});
      return;
    }
    ws.agents.splice(idx, 1);
    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'System Admin',
      entityId: target.id,
      action: 'USER_REMOVED',
      summary: `Removed ${target.name} (${target.email}) from ${ws.organization.name}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'admin'});
    res.json({deleted: true, id: target.id});
  });

  app.delete('/api/admin/invitations/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'team', 'approve')) return;
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    const idx = ws.invitations.findIndex((i) => i.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Invitation not found.'});
      return;
    }
    const [removed] = ws.invitations.splice(idx, 1);
    appendAudit(ws, {
      actorName: ctx.user.name,
      actorRole: ctx.membership.role,
      module: 'System Admin',
      entityId: removed.id,
      action: 'INVITE_REVOKED',
      summary: `Revoked ${removed.roleId} invitation ${removed.id}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'team'});
    res.json({deleted: true, id: removed.id});
  });

  app.delete('/api/admin/departments/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'edit')) return;
    ws.departments = (ws.departments || []).filter((d) => d.id !== req.params.id);
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'admin'});
    res.json({deleted: true, id: req.params.id});
  });

  app.delete('/api/admin/locations/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'edit')) return;
    ws.locations = (ws.locations || []).filter((l) => l.id !== req.params.id);
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'admin'});
    res.json({deleted: true, id: req.params.id});
  });

  app.delete('/api/admin/support-groups/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'edit')) return;
    ws.supportGroups = (ws.supportGroups || []).filter((g) => g.id !== req.params.id);
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'admin'});
    res.json({deleted: true, id: req.params.id});
  });

  app.delete('/api/admin/vendors/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'admin', 'edit')) return;
    ws.vendors = (ws.vendors || []).filter((v) => v.id !== req.params.id);
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'admin'});
    res.json({deleted: true, id: req.params.id});
  });

  // --- SUBSCRIPTION, SEAT ALLOWANCE & WHOP BILLING ---
  const processedWhopWebhooks = new Set<string>();

  app.post(['/api/webhooks/whop', '/api/billing/webhook'], (req, res) => {
    const webhookSecret = (process.env.WHOP_WEBHOOK_SECRET || '').trim();
    if (!webhookSecret) {
      res.status(503).json({error: 'WHOP_WEBHOOK_SECRET is not configured on this server.'});
      return;
    }

    const rawBody =
      (req as express.Request & {rawBody?: string}).rawBody ??
      (typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));

    const check = verifyWhopWebhookSignature({
      rawBody,
      headers: req.headers,
      secret: webhookSecret,
    });

    if (!check.valid) {
      res.status(400).json({error: check.reason || 'Invalid Whop webhook signature.'});
      return;
    }

    if (check.webhookId && processedWhopWebhooks.has(check.webhookId)) {
      res.json({received: true, duplicate: true});
      return;
    }

    const payload = (req.body || {}) as {
      id?: string;
      type?: string;
      action?: string;
      data?: {
        id?: string;
        user_id?: string;
        membership_id?: string;
        manage_url?: string;
        status?: string;
        metadata?: Record<string, unknown>;
        membership?: {
          id?: string;
          manage_url?: string;
        };
      };
    };

    const eventType = String(payload.type || payload.action || '').toLowerCase();
    const data = payload.data || {};
    const metadata = data.metadata || {};
    const orgId = typeof metadata.orgId === 'string' ? metadata.orgId : '';
    const ws = orgId ? multiStore.organizations[orgId] : undefined;

    if (check.webhookId) {
      processedWhopWebhooks.add(check.webhookId);
      if (processedWhopWebhooks.size > 1000) {
        const firstKey = processedWhopWebhooks.values().next().value;
        if (firstKey) processedWhopWebhooks.delete(firstKey);
      }
    }

    if (ws) {
      const nextPlanId =
        typeof metadata.planId === 'string' &&
        ws.plans.some((p) => p.id === metadata.planId)
          ? (metadata.planId as PlanTierId)
          : ws.subscription.planId;
      const nextInterval: BillingInterval =
        metadata.interval === 'yearly' ? 'yearly' : metadata.interval === 'monthly' ? 'monthly' : ws.subscription.interval;

      const membershipId =
        data.membership_id ||
        data.membership?.id ||
        (typeof data.id === 'string' && data.id.startsWith('mem_') ? data.id : undefined);

      if (
        eventType === 'payment.succeeded' ||
        eventType === 'membership.activated' ||
        eventType === 'membership.went_valid'
      ) {
        const prevPlan = ws.subscription.planId;
        ws.subscription.planId = nextPlanId;
        ws.subscription.interval = nextInterval;
        ws.subscription.status = 'active';
        ws.subscription.whopMode = 'live';
        if (data.user_id) ws.subscription.whopCustomerId = data.user_id;
        if (membershipId) ws.subscription.whopMembershipId = membershipId;
        ws.subscription.currentPeriodEnd = new Date(
          Date.now() + (nextInterval === 'yearly' ? 365 : 30) * 24 * 3600 * 1000,
        ).toISOString();
        ws.organization.planId = nextPlanId;
        appendAudit(ws, {
          actorName: 'Whop Billing Webhook',
          actorRole: 'Billing Gateway',
          module: 'Billing',
          entityId: membershipId || nextPlanId,
          action: 'WHOP_SUBSCRIPTION_ACTIVATED',
          summary: `Whop webhook (${eventType}) confirmed ${nextPlanId} (${nextInterval}) subscription`,
          beforeValue: prevPlan,
          afterValue: nextPlanId,
        });
        saveStore();
        broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'billing', entityId: nextPlanId});
      } else if (
        eventType === 'membership.deactivated' ||
        eventType === 'membership.went_invalid' ||
        eventType === 'payment.failed'
      ) {
        ws.subscription.status = 'past_due';
        appendAudit(ws, {
          actorName: 'Whop Billing Webhook',
          actorRole: 'Billing Gateway',
          module: 'Billing',
          entityId: membershipId || ws.subscription.planId,
          action: 'WHOP_SUBSCRIPTION_PAST_DUE',
          summary: `Whop webhook (${eventType}) marked workspace subscription past_due`,
        });
        saveStore();
        broadcastEvent(ws.organization.id, {
          type: 'workspace:updated',
          module: 'billing',
          entityId: ws.subscription.planId,
        });
      }
    }

    res.json({received: true});
  });

  app.patch('/api/agents/:id/seat', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'billing', 'edit')) return;
    const agent = ws.agents.find((a) => a.id === req.params.id);
    if (!agent) {
      res.status(404).json({error: 'Member not found.'});
      return;
    }
    const {activeSeat, actorName, actorRole} = req.body as {
      activeSeat?: boolean;
      actorName?: string;
      actorRole?: string;
    };
    const nextState = typeof activeSeat === 'boolean' ? activeSeat : !agent.activeSeat;

    if (nextState && !agent.activeSeat) {
      if (!enforceSeatAllowance(ws, res)) return;
    }

    agent.activeSeat = nextState;
    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Billing & Seats',
      entityId: agent.id,
      action: nextState ? 'SEAT_ACTIVATED' : 'SEAT_DEACTIVATED',
      summary: `${nextState ? 'Activated' : 'Deactivated'} support seat for ${agent.name}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'billing', entityId: agent.id});
    res.json(agent);
  });

  app.post('/api/billing/checkout', async (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'billing', 'approve')) return;
    const {planId, interval, actorName, actorRole} = req.body as {
      planId?: PlanTierId;
      interval?: BillingInterval;
      actorName?: string;
      actorRole?: string;
    };
    const plan = ws.plans.find((p) => p.id === planId);
    if (!plan) {
      res.status(400).json({error: 'Valid subscription plan is required.'});
      return;
    }
    const billingInterval: BillingInterval = interval === 'yearly' ? 'yearly' : 'monthly';
    const whopKey = (process.env.WHOP_API_KEY || '').trim();
    const appUrl = process.env.APP_URL || 'http://localhost:3000';

    const checkoutPayload = whopKey
      ? buildWhopCheckoutPayload({
          plan,
          interval: billingInterval,
          orgId: ws.organization.id,
          orgName: ws.organization.name,
          orgSlug: ws.organization.slug,
          appUrl,
        })
      : null;

    if (whopKey && checkoutPayload) {
      try {
        const whopRes = await fetch('https://api.whop.com/api/v1/checkout_configurations', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${whopKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(checkoutPayload),
        });

        if (whopRes.ok) {
          const config = (await whopRes.json()) as {id?: string; purchase_url?: string};
          if (config.purchase_url) {
            appendAudit(ws, {
              actorName,
              actorRole,
              module: 'Billing',
              entityId: config.id || plan.id,
              action: 'WHOP_CHECKOUT_CREATED',
              summary: `Initiated Whop Checkout for ${plan.name} (${billingInterval})`,
            });
            saveStore();
            res.json({
              mode: 'whop',
              url: config.purchase_url,
              checkoutConfigId: config.id,
              subscription: ws.subscription,
            });
            return;
          }
        }
      } catch (err) {
        console.error('[Whop] Checkout configuration request failed:', err);
      }
    }

    const prevPlan = ws.subscription.planId;
    ws.subscription.planId = plan.id;
    ws.subscription.interval = billingInterval;
    ws.subscription.status = 'active';
    ws.subscription.whopMode = whopKey ? 'live' : 'sandbox';
    ws.subscription.currentPeriodEnd = new Date(
      Date.now() + (billingInterval === 'yearly' ? 365 : 30) * 24 * 3600 * 1000,
    ).toISOString();
    ws.organization.planId = plan.id;

    appendAudit(ws, {
      actorName,
      actorRole,
      module: 'Billing',
      entityId: plan.id,
      action: 'SUBSCRIPTION_UPDATED',
      summary: `Updated ${ws.organization.name} subscription to ${plan.name} (${billingInterval})`,
      beforeValue: prevPlan,
      afterValue: plan.id,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'billing', entityId: plan.id});
    res.json({
      mode: 'sandbox',
      subscription: ws.subscription,
      message: `Subscription switched to ${plan.name} (${billingInterval}).`,
    });
  });

  app.post('/api/billing/portal', async (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'billing', 'approve')) return;
    const whopKey = (process.env.WHOP_API_KEY || '').trim();

    if (whopKey) {
      const membershipId =
        ws.subscription.whopMembershipId ||
        (ws.subscription.whopCustomerId.startsWith('mem_')
          ? ws.subscription.whopCustomerId
          : undefined);

      if (membershipId) {
        try {
          const whopRes = await fetch(
            `https://api.whop.com/api/v1/memberships/${encodeURIComponent(membershipId)}`,
            {
              method: 'GET',
              headers: {
                Authorization: `Bearer ${whopKey}`,
                'Content-Type': 'application/json',
              },
            },
          );
          if (whopRes.ok) {
            const membership = (await whopRes.json()) as {manage_url?: string};
            if (membership.manage_url) {
              res.json({mode: 'whop', url: membership.manage_url});
              return;
            }
          }
        } catch (err) {
          console.error('[Whop] Membership manage_url lookup failed:', err);
        }
      }

      res.json({mode: 'whop', url: 'https://whop.com/orders'});
      return;
    }

    res.json({
      mode: 'sandbox',
      subscription: ws.subscription,
      message: 'Whop Billing Portal operates in workspace sandbox until WHOP_API_KEY is configured.',
    });
  });

  // --- TICKET CSAT FEEDBACK ---
  app.post('/api/tickets/:id/feedback', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'tickets', 'create')) return;
    const ticket = ws.tickets.find((t) => t.id === req.params.id);
    if (!ticket) {
      res.status(404).json({error: 'Ticket not found.'});
      return;
    }
    if (ticket.status !== 'resolved' && ticket.status !== 'closed') {
      res.status(400).json({error: 'Feedback can only be recorded once a ticket is resolved or closed.'});
      return;
    }
    const {score, note} = req.body as {score?: number; note?: string};
    const numericScore = Number(score);
    if (!Number.isInteger(numericScore) || numericScore < 1 || numericScore > 5) {
      res.status(400).json({error: 'Rating score must be an integer between 1 and 5.'});
      return;
    }
    const ctx = (req as express.Request & {opslyAuth?: AuthRequestContext}).opslyAuth!;
    ticket.csat = {
      score: numericScore as 1 | 2 | 3 | 4 | 5,
      note: typeof note === 'string' && note.trim() ? note.trim().slice(0, 500) : undefined,
      submittedBy: ctx.user.name,
      submittedAt: new Date().toISOString(),
    };
    ticket.updatedAt = ticket.csat.submittedAt;
    appendAudit(ws, {
      module: 'Tickets',
      entityId: ticket.id,
      action: 'CSAT_RECORDED',
      summary: `Recorded ${numericScore}/5 satisfaction score on ${ticket.id}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'tickets', entityId: ticket.id});
    res.json(ticket);
  });

  // --- ROUTING AUTOMATION RULES & CANNED MACROS ---
  app.post('/api/automation-rules', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'automation', 'create')) return;
    const body = req.body as Partial<AutomationRule>;
    const name = body.name?.trim();
    if (!name) {
      res.status(400).json({error: 'Rule name is required.'});
      return;
    }
    const actionTeam = body.actionTeam?.trim() || ws.teams[0] || 'Core Triage';
    const validKind: TicketKind | 'any' =
      body.matchKind === 'incident' ||
      body.matchKind === 'request' ||
      body.matchKind === 'problem' ||
      body.matchKind === 'change' ||
      body.matchKind === 'inquiry'
        ? body.matchKind
        : 'any';
    const validPriority: TicketPriority | undefined =
      body.actionPriority === 'critical' ||
      body.actionPriority === 'high' ||
      body.actionPriority === 'medium' ||
      body.actionPriority === 'low'
        ? body.actionPriority
        : undefined;
    const validAssigneeId =
      body.actionAssigneeId && ws.agents.some((a) => a.id === body.actionAssigneeId)
        ? body.actionAssigneeId
        : null;

    if (!ws.automationRules) ws.automationRules = [];
    const rule: AutomationRule = {
      id: nextPrefixedId('AUT', ws.automationRules, 100),
      name,
      enabled: body.enabled !== false,
      matchKeyword: (body.matchKeyword || '').trim().slice(0, 64),
      matchCategory: (body.matchCategory || 'any').trim(),
      matchKind: validKind,
      actionTeam,
      actionPriority: validPriority,
      actionAssigneeId: validAssigneeId,
      runsCount: 0,
      createdAt: new Date().toISOString(),
    };
    ws.automationRules.unshift(rule);
    appendAudit(ws, {
      module: 'Automation',
      entityId: rule.id,
      action: 'RULE_CREATED',
      summary: `Created routing rule "${rule.name}" -> ${rule.actionTeam}`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'automation', entityId: rule.id});
    res.status(201).json(rule);
  });

  app.patch('/api/automation-rules/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'automation', 'edit')) return;
    const rule = (ws.automationRules || []).find((r) => r.id === req.params.id);
    if (!rule) {
      res.status(404).json({error: 'Automation rule not found.'});
      return;
    }
    const {enabled} = req.body as {enabled?: boolean};
    if (typeof enabled === 'boolean') {
      rule.enabled = enabled;
    }
    appendAudit(ws, {
      module: 'Automation',
      entityId: rule.id,
      action: 'RULE_TOGGLED',
      summary: `${rule.enabled ? 'Enabled' : 'Paused'} routing rule "${rule.name}"`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'automation', entityId: rule.id});
    res.json(rule);
  });

  app.delete('/api/automation-rules/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'automation', 'approve')) return;
    const idx = (ws.automationRules || []).findIndex((r) => r.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Automation rule not found.'});
      return;
    }
    const [removed] = ws.automationRules.splice(idx, 1);
    appendAudit(ws, {
      module: 'Automation',
      entityId: removed.id,
      action: 'RULE_DELETED',
      summary: `Deleted routing rule "${removed.name}"`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'automation', entityId: removed.id});
    res.json({deleted: true, id: removed.id});
  });

  app.post('/api/canned-responses', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'automation', 'create')) return;
    const {title, category, body} = req.body as {title?: string; category?: string; body?: string};
    if (!title?.trim() || !body?.trim()) {
      res.status(400).json({error: 'Macro title and reply text are required.'});
      return;
    }
    const item = {
      id: nextPrefixedId('CAN', ws.cannedResponses, 100),
      title: title.trim().slice(0, 100),
      category: category?.trim() || ws.categories[0] || 'General Support',
      body: body.trim().slice(0, 2000),
    };
    ws.cannedResponses.unshift(item);
    appendAudit(ws, {
      module: 'Automation',
      entityId: item.id,
      action: 'CANNED_RESPONSE_CREATED',
      summary: `Added canned macro "${item.title}" (${item.category})`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'automation', entityId: item.id});
    res.status(201).json(item);
  });

  app.delete('/api/canned-responses/:id', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'automation', 'edit')) return;
    const idx = ws.cannedResponses.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({error: 'Canned response not found.'});
      return;
    }
    const [removed] = ws.cannedResponses.splice(idx, 1);
    appendAudit(ws, {
      module: 'Automation',
      entityId: removed.id,
      action: 'CANNED_RESPONSE_DELETED',
      summary: `Removed canned macro "${removed.title}"`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'automation', entityId: removed.id});
    res.json({deleted: true, id: removed.id});
  });

  // --- WORKING-HOURS SLA EVALUATION & SCHEDULED ENGINE ---
  app.post('/api/sla/evaluate', (req, res) => {
    const ws = getOrgWorkspace(req, res);
    if (!ws) return;
    if (!checkPermission(ws, req, res, 'sla', 'edit')) return;
    const result = runWorkspaceSlaEvaluation(ws);
    appendAudit(ws, {
      module: 'SLA Engine',
      entityId: ws.organization.id,
      action: 'SLA_CLOCKS_EVALUATED',
      summary: `Evaluated UTC SLA clocks across ${ws.tickets.length} tickets (${result.updatedCount} updated · ${result.breachedCount} breached · ${result.atRiskCount} at risk · ${result.pausedCount} paused)`,
    });
    saveStore();
    broadcastEvent(ws.organization.id, {type: 'workspace:updated', module: 'sla'});
    res.json({
      evaluated: ws.tickets.length,
      ...result,
    });
  });

  // Secret-protected SLA sweep endpoint invoked by Cloudflare Worker Cron Trigger (`*/5 * * * *`)
  app.post('/api/sla/cron', (req, res) => {
    const expectedSecret = (process.env.SLA_CRON_SECRET || '').trim();
    if (!expectedSecret) {
      res.status(503).json({error: 'SLA_CRON_SECRET is not configured on this server.'});
      return;
    }
    const providedSecret = String(req.header('x-cron-secret') || '');
    const expectedBuf = Buffer.from(expectedSecret, 'utf8');
    const providedBuf = Buffer.from(providedSecret, 'utf8');
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      res.status(401).json({error: 'Invalid cron secret.'});
      return;
    }

    let orgsEvaluated = 0;
    let totalUpdated = 0;
    let totalBreached = 0;
    let totalAtRisk = 0;
    let totalPaused = 0;

    for (const orgWs of Object.values(multiStore.organizations)) {
      orgsEvaluated += 1;
      const summary = runWorkspaceSlaEvaluation(orgWs);
      totalUpdated += summary.updatedCount;
      totalBreached += summary.breachedCount;
      totalAtRisk += summary.atRiskCount;
      totalPaused += summary.pausedCount;
      if (summary.updatedCount > 0) {
        broadcastEvent(orgWs.organization.id, {type: 'workspace:updated', module: 'sla'});
      }
    }
    if (totalUpdated > 0) saveStore();

    res.json({
      ok: true,
      orgsEvaluated,
      updatedCount: totalUpdated,
      breachedCount: totalBreached,
      atRiskCount: totalAtRisk,
      pausedCount: totalPaused,
      timestamp: new Date().toISOString(),
    });
  });

  // Periodic background SLA sweep every 60s (server-side UTC, independent of browser timers)
  setInterval(() => {
    let anyChanged = false;
    for (const orgWs of Object.values(multiStore.organizations)) {
      const res = runWorkspaceSlaEvaluation(orgWs);
      if (res.updatedCount > 0) {
        anyChanged = true;
        broadcastEvent(orgWs.organization.id, {type: 'workspace:updated', module: 'sla'});
      }
    }
    if (anyChanged) saveStore();
  }, 60_000);

  if (process.env.NODE_ENV !== 'production') {
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const viteReadyPromise = import('vite').then(({createServer: createViteServer}) =>
      createViteServer({
        server: {
          middlewareMode: true,
          ...(hmrDisabled ? {hmr: false, ws: false} : {}),
        },
        appType: 'spa',
      }),
    );

    app.use((req, res, next) => {
      viteReadyPromise
        .then((vite) => vite.middlewares(req, res, next))
        .catch(next);
    });
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const cliPortArgIdx = process.argv.findIndex((arg) => arg === '--port' || arg.startsWith('--port='));
  let cliPort: number | undefined;
  if (cliPortArgIdx !== -1) {
    const raw = process.argv[cliPortArgIdx];
    const value = raw.includes('=') ? raw.split('=')[1] : process.argv[cliPortArgIdx + 1];
    const parsed = Number(value);
    if (Number.isFinite(parsed) && parsed > 0) cliPort = parsed;
  }
  const port = cliPort || Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`OpslyDesk server + WebSocket running on http://0.0.0.0:${port}`);
  });
}

startServer();
