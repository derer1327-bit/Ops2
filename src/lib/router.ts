import type {PageKey, PlanTierId} from '../types/opsly';

export type PublicPageSlug = 'home' | 'capabilities' | 'solutions' | 'pricing' | 'security' | 'docs';
export type AuthRouteMode = 'login' | 'register' | 'invite' | 'claim_demo' | 'forgot_password';

export type AppRoute =
  | {area: 'public'; page: PublicPageSlug}
  | {area: 'auth'; mode: AuthRouteMode; planId?: PlanTierId; inviteToken?: string}
  | {area: 'app'; page: PageKey; ticketId?: string | null; entityId?: string | null};

const APP_PAGE_TO_SLUG: Record<PageKey, string> = {
  overview: 'overview',
  portal: 'portal',
  tickets: 'tickets',
  incidents: 'incidents',
  chat: 'chat',
  inquiries: 'inquiries',
  problems: 'problems',
  changes: 'changes',
  catalog: 'catalog',
  approvals: 'approvals',
  sla: 'sla',
  ai_assistant: 'ai-assistant',
  assets_cmdb: 'assets-cmdb',
  cmdb: 'cmdb',
  kb: 'kb',
  notifications: 'notifications',
  automation: 'automation',
  reports: 'reports',
  team: 'team',
  governance: 'governance',
  admin: 'admin',
  billing: 'billing',
  profile: 'profile',
  docs: 'docs',
};

const SLUG_TO_APP_PAGE: Record<string, PageKey> = {
  overview: 'overview',
  portal: 'portal',
  tickets: 'tickets',
  incidents: 'incidents',
  chat: 'chat',
  inquiries: 'inquiries',
  problems: 'problems',
  changes: 'changes',
  catalog: 'catalog',
  approvals: 'approvals',
  sla: 'sla',
  'ai-assistant': 'ai_assistant',
  ai_assistant: 'ai_assistant',
  'assets-cmdb': 'assets_cmdb',
  assets_cmdb: 'assets_cmdb',
  cmdb: 'cmdb',
  kb: 'kb',
  notifications: 'notifications',
  automation: 'automation',
  reports: 'reports',
  team: 'team',
  governance: 'governance',
  admin: 'admin',
  billing: 'billing',
  profile: 'profile',
  docs: 'docs',
};

export function parseRoute(pathname: string, search: string): AppRoute {
  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(search || '');
  const inviteQuery = params.get('invite') || undefined;
  const planQuery = params.get('plan');
  const validPlan: PlanTierId | undefined =
    planQuery === 'starter' || planQuery === 'growth' || planQuery === 'enterprise'
      ? planQuery
      : undefined;

  if (inviteQuery && !cleanPath.startsWith('/app')) {
    return {area: 'auth', mode: 'invite', inviteToken: inviteQuery};
  }

  if (cleanPath === '/' || cleanPath === '/index.html') {
    return {area: 'public', page: 'home'};
  }
  if (cleanPath === '/capabilities') return {area: 'public', page: 'capabilities'};
  if (cleanPath === '/solutions') return {area: 'public', page: 'solutions'};
  if (cleanPath === '/pricing') return {area: 'public', page: 'pricing'};
  if (cleanPath === '/security') return {area: 'public', page: 'security'};
  if (cleanPath === '/docs' || cleanPath === '/documentation') return {area: 'public', page: 'docs'};

  if (cleanPath === '/auth/login' || cleanPath === '/login') {
    return {area: 'auth', mode: 'login'};
  }
  if (cleanPath === '/auth/register' || cleanPath === '/register') {
    return {area: 'auth', mode: 'register', planId: validPlan};
  }
  if (cleanPath === '/auth/forgot-password' || cleanPath === '/forgot-password') {
    return {area: 'auth', mode: 'forgot_password'};
  }
  if (cleanPath === '/auth/invite' || cleanPath === '/invite') {
    return {area: 'auth', mode: 'invite', inviteToken: inviteQuery};
  }
  if (cleanPath === '/auth/claim' || cleanPath === '/claim') {
    return {area: 'auth', mode: 'claim_demo'};
  }

  if (cleanPath === '/app' || cleanPath.startsWith('/app/')) {
    const rest = cleanPath.slice(4).replace(/^\/+/, '');
    const [seg1, seg2] = rest.split('/');
    const pageKey = SLUG_TO_APP_PAGE[seg1 || 'overview'] || 'overview';
    const decodedId = seg2 ? decodeURIComponent(seg2) : null;
    if (pageKey === 'tickets' && decodedId) {
      return {area: 'app', page: 'tickets', ticketId: decodedId, entityId: decodedId};
    }
    return {area: 'app', page: pageKey, ticketId: null, entityId: decodedId};
  }

  return {area: 'public', page: 'home'};
}

export function buildPath(route: AppRoute): string {
  if (route.area === 'public') {
    if (route.page === 'home') return '/';
    return `/${route.page}`;
  }
  if (route.area === 'auth') {
    if (route.mode === 'register') {
      return route.planId ? `/auth/register?plan=${encodeURIComponent(route.planId)}` : '/auth/register';
    }
    if (route.mode === 'forgot_password') return '/auth/forgot-password';
    if (route.mode === 'invite') {
      return route.inviteToken
        ? `/auth/invite?invite=${encodeURIComponent(route.inviteToken)}`
        : '/auth/invite';
    }
    if (route.mode === 'claim_demo') return '/auth/claim';
    return '/auth/login';
  }
  const slug = APP_PAGE_TO_SLUG[route.page] || 'overview';
  const itemId = route.ticketId || route.entityId;
  if (itemId) {
    return `/app/${slug}/${encodeURIComponent(itemId)}`;
  }
  return `/app/${slug}`;
}
