export type TicketStatus = 'open' | 'in_progress' | 'waiting' | 'resolved' | 'closed' | 'cancelled';
export type IncidentLifecycleStatus =
  | 'New'
  | 'Assigned'
  | 'In Progress'
  | 'Pending'
  | 'Resolved'
  | 'Closed'
  | 'Cancelled';
export type TicketPriority = 'critical' | 'high' | 'medium' | 'low';
export type TicketImpact = 'enterprise' | 'department' | 'user';
export type TicketUrgency = 'critical' | 'high' | 'medium' | 'low';
export type TicketKind = 'incident' | 'request' | 'problem' | 'change' | 'inquiry';
export type SlaState = 'on_track' | 'at_risk' | 'breached' | 'met' | 'paused';

export type EnterpriseRoleId =
  | 'super_admin'
  | 'itsm_admin'
  | 'it_manager'
  | 'service_desk_manager'
  | 'service_desk_agent'
  | 'it_technician'
  | 'asset_manager'
  | 'change_manager'
  | 'approver'
  | 'employee'
  | 'auditor';

// Includes legacy aliases for backwards compatibility with stored records
export type RoleId = EnterpriseRoleId | 'admin' | 'agent' | 'viewer';

export type PageKey =
  | 'overview'
  | 'portal'
  | 'tickets'
  | 'incidents'
  | 'chat'
  | 'inquiries'
  | 'problems'
  | 'changes'
  | 'catalog'
  | 'approvals'
  | 'sla'
  | 'ai_assistant'
  | 'assets_cmdb'
  | 'cmdb'
  | 'kb'
  | 'notifications'
  | 'automation'
  | 'reports'
  | 'team'
  | 'governance'
  | 'admin'
  | 'billing'
  | 'profile'
  | 'docs';

export type PermissionAction = 'view' | 'create' | 'edit' | 'approve';

export type PermissionMatrix = Record<RoleId, Record<PageKey, Record<PermissionAction, boolean>>>;

export interface OrganizationSummary {
  id: string;
  name: string;
  slug: string;
  planId: PlanTierId;
  timezone?: string;
  defaultLanguage?: 'en' | 'ar';
  createdAt: string;
}

export interface OrganizationInvitation {
  id: string;
  token: string;
  orgId: string;
  orgName: string;
  roleId: RoleId;
  team: string;
  invitedBy: string;
  invitedEmail?: string;
  createdAt: string;
  acceptedBy?: string;
  acceptedAt?: string;
}

export interface Agent {
  id: string;
  name: string;
  role: string;
  roleId: RoleId;
  email: string;
  team: string;
  department?: string;
  location?: string;
  jobTitle?: string;
  phone?: string;
  avatar: string;
  activeSeat: boolean;
}

export interface DepartmentRecord {
  id: string;
  name: string;
  managerName: string;
  costCenter: string;
  location: string;
}

export interface LocationRecord {
  id: string;
  name: string;
  city: string;
  country: string;
  timezone: string;
}

export interface SupportGroupRecord {
  id: string;
  name: string;
  leadName: string;
  email: string;
  memberIds: string[];
}

export interface TicketAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
  storageUrl?: string;
}

export interface TicketComment {
  id: string;
  authorName: string;
  authorRole: 'agent' | 'requester' | 'system';
  authorAvatar?: string;
  visibility: 'public' | 'internal';
  body: string;
  createdAt: string;
}

export interface TicketHistoryEntry {
  id: string;
  timestamp: string;
  actorName: string;
  field: string;
  oldValue?: string;
  newValue?: string;
  note?: string;
}

export interface TicketCsat {
  score: 1 | 2 | 3 | 4 | 5;
  note?: string;
  submittedBy: string;
  submittedAt: string;
}

export interface Ticket {
  id: string;
  ticketNumber?: string;
  subject: string;
  description: string;
  kind: TicketKind;
  category: string;
  team: string;
  queue: string;
  status: TicketStatus;
  lifecycleStatus?: IncidentLifecycleStatus;
  priority: TicketPriority;
  impact?: TicketImpact;
  urgency?: TicketUrgency;
  department: string;
  requesterName: string;
  requesterEmail: string;
  assigneeId: string | null;
  watchers: string[];
  attachments: TicketAttachment[];
  assetId: string | null;
  linkedIncidentIds?: string[];
  duplicateOfId?: string | null;
  escalated?: boolean;
  escalationLevel?: number;
  reopenCount?: number;
  reopenedAt?: string | null;
  slaResponseDueAt?: string;
  slaRespondedAt?: string | null;
  slaDueAt: string;
  slaFlag: SlaState;
  slaPausedAt?: string | null;
  slaPausedMinutes?: number;
  slaFirstResponseMet: boolean;
  createdAt: string;
  updatedAt: string;
  resolvedAt?: string | null;
  closedAt?: string | null;
  channel: 'Portal' | 'Email' | 'Slack' | 'API' | 'Live Chat' | 'AI Assistant';
  comments: TicketComment[];
  history?: TicketHistoryEntry[];
  mergedIntoId?: string;
  csat?: TicketCsat;
}

export interface AutomationRule {
  id: string;
  name: string;
  enabled: boolean;
  matchKeyword: string;
  matchCategory: string;
  matchKind: TicketKind | 'any';
  actionTeam: string;
  actionPriority?: TicketPriority;
  actionAssigneeId: string | null;
  runsCount: number;
  createdAt: string;
}

export interface CannedResponse {
  id: string;
  title: string;
  category: string;
  body: string;
}

export interface ChatMessage {
  id: string;
  senderName: string;
  senderRole: 'agent' | 'employee' | 'system';
  senderAvatar?: string;
  body: string;
  createdAt: string;
}

export interface ChatThread {
  id: string;
  participantName: string;
  participantEmail: string;
  department: string;
  topic: string;
  status: 'active' | 'resolved';
  assigneeId: string | null;
  linkedTicketId?: string;
  updatedAt: string;
  messages: ChatMessage[];
}

export interface UserInquiry {
  id: string;
  senderName: string;
  senderEmail: string;
  department: string;
  channel: 'Web Portal' | 'Slack Bridge' | 'Email Intake';
  subject: string;
  message: string;
  receivedAt: string;
  triageState: 'new' | 'replied' | 'converted' | 'archived';
  linkedTicketId?: string;
  quickReply?: string;
  repliedBy?: string;
  repliedAt?: string;
}

export interface CorrectiveAction {
  id: string;
  title: string;
  ownerName: string;
  dueDate: string;
  completed: boolean;
}

export interface ProblemRecord {
  id: string;
  title: string;
  description: string;
  status: 'investigating' | 'root_cause' | 'known_error' | 'resolved';
  priority: TicketPriority;
  ownerId: string | null;
  knownErrorId?: string;
  rootCause: string;
  workaround: string;
  correctiveActions?: CorrectiveAction[];
  linkedTicketIds: string[];
  assetId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ChangeApprovalStage {
  id: string;
  stageName: string;
  roleRequired: string;
  status: 'pending' | 'approved' | 'rejected';
  decidedBy?: string;
  decidedAt?: string;
  decisionNote?: string;
}

export interface ChangeRecord {
  id: string;
  title: string;
  description: string;
  implementationPlan: string;
  rollbackPlan: string;
  impactAnalysis?: string;
  postImplementationReview?: string;
  affectedServices?: string[];
  planLocked: boolean;
  changeType: 'standard' | 'normal' | 'emergency';
  risk: 'low' | 'medium' | 'high';
  status: 'pending_approval' | 'approved' | 'scheduled' | 'implemented' | 'rejected';
  requesterName: string;
  ownerId: string | null;
  approverName?: string;
  approvalStages: ChangeApprovalStage[];
  linkedProblemIds: string[];
  scheduledWindow: string;
  assetId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CatalogFormField {
  id: string;
  label: string;
  type: 'text' | 'select' | 'date';
  required: boolean;
  placeholder?: string;
  options?: string[];
}

export type AudienceRule = 'All Employees' | 'Engineering & Infra' | 'Finance & Ops' | 'Managers Only';

export interface CatalogItem {
  id: string;
  name: string;
  category: string;
  deliverySlaHours: number;
  audienceRule: AudienceRule;
  approvalStages: string[];
  fulfilmentTaskTemplates: string[];
  formFields: CatalogFormField[];
  description: string;
  defaultAssigneeTeam: string;
}

export interface FulfilmentTask {
  id: string;
  title: string;
  completed: boolean;
  completedBy?: string;
  completedAt?: string;
}

export interface CatalogRequest {
  id: string;
  catalogItemId: string;
  catalogItemName: string;
  requesterName: string;
  requesterEmail: string;
  department: string;
  formResponses: Record<string, string>;
  justification: string;
  status: 'submitted' | 'approved' | 'provisioning' | 'fulfilled' | 'rejected';
  approvalStages: ChangeApprovalStage[];
  fulfilmentTasks: FulfilmentTask[];
  assigneeId: string | null;
  createdAt: string;
  updatedAt: string;
}

export type KnowledgeArticleStatus = 'draft' | 'pending_approval' | 'approved' | 'expired' | 'archived';

export interface KnowledgeArticle {
  id: string;
  title: string;
  category: string;
  tags?: string[];
  summary: string;
  content: string;
  status?: KnowledgeArticleStatus;
  version?: number;
  expiresAt?: string;
  approvedBy?: string;
  approvedAt?: string;
  updatedAt: string;
  authorName: string;
  helpfulCount: number;
}

export type AssetLifecycle =
  | 'Requested'
  | 'Purchased'
  | 'In Stock'
  | 'Assigned'
  | 'Maintenance'
  | 'Retired'
  | 'Procured'
  | 'Operational'
  | 'Degraded';

export type AssetCategoryType =
  | 'Laptop'
  | 'Desktop'
  | 'Monitor'
  | 'Printer'
  | 'Server'
  | 'Network Equipment'
  | 'Mobile Phone'
  | 'Software License'
  | 'Accessories'
  | 'Service'
  | 'Database'
  | 'Network'
  | 'Identity'
  | 'Workstation'
  | 'SaaS License';

export interface AssetMaintenanceLog {
  id: string;
  date: string;
  summary: string;
  performedBy: string;
  costUsd?: number;
}

export interface AssetAssignmentLog {
  id: string;
  action: 'assigned' | 'transferred' | 'returned' | 'audit' | 'retired';
  employeeName: string;
  employeeEmail?: string;
  department: string;
  location: string;
  timestamp: string;
  actorName: string;
  note?: string;
}

export interface AssetItem {
  id: string;
  assetCode?: string;
  name: string;
  type: AssetCategoryType;
  manufacturer?: string;
  model?: string;
  ownerName: string;
  assignedToEmail?: string;
  department: string;
  serialOrTag: string;
  status: AssetLifecycle;
  location: string;
  environment?: 'Production' | 'Staging' | 'Corporate';
  purchaseDate?: string;
  warrantyExpiry?: string;
  vendorName?: string;
  expectedReturnAt?: string;
  lastAuditAt?: string;
  maintenanceLogs?: AssetMaintenanceLog[];
  assignmentHistory?: AssetAssignmentLog[];
}

export interface CmdbRelation {
  id: string;
  sourceAssetId: string;
  targetAssetId: string;
  relationType: 'depends_on' | 'hosts' | 'routes_to' | 'authenticates' | 'reads_from';
}

export interface HolidayEntry {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
}

export interface BusinessCalendar {
  id: string;
  name: string;
  timezone: string;
  workdays: number[]; // 0=Sun..6=Sat
  startHour: number;
  endHour: number;
  holidays: HolidayEntry[];
}

export interface SlaPolicy {
  id: string;
  priority: TicketPriority;
  firstResponseMinutes: number;
  resolutionMinutes: number;
  workingHoursOnly: boolean;
  businessCalendar: string;
  calendarId?: string;
  timezone?: string;
  warningThresholdPct?: number;
  escalationTargetTeam?: string;
  pauseOnPending?: boolean;
}

export interface SlaEventRecord {
  id: string;
  ticketId: string;
  eventType: 'started' | 'paused' | 'resumed' | 'warning' | 'breached' | 'escalated' | 'met';
  timestamp: string;
  detail: string;
}

export interface NotificationItem {
  id: string;
  recipientEmail: string;
  type: 'sla_warning' | 'ticket_assigned' | 'approval_request' | 'asset_alert' | 'change_notice' | 'system';
  title: string;
  message: string;
  entityModule?: PageKey;
  entityId?: string;
  read: boolean;
  createdAt: string;
  channels: Array<'in_app' | 'email' | 'push'>;
}

export interface VendorRecord {
  id: string;
  name: string;
  contactEmail: string;
  supportPhone: string;
  contractNumber?: string;
  contractRenewalDate?: string;
}

export interface AiChatMessageRecord {
  id: string;
  role: 'user' | 'assistant' | 'system';
  text: string;
  timestamp: string;
  citedArticles?: Array<{id: string; title: string; category: string}>;
  suggestedAction?: {
    type: 'create_incident' | 'escalate_human' | 'none';
    title?: string;
    category?: string;
    priority?: TicketPriority;
    impact?: TicketImpact;
    urgency?: TicketUrgency;
    summary?: string;
  };
  helpfulFeedback?: 'helpful' | 'not_helpful';
}

export interface AiActivityLog {
  id: string;
  userEmail: string;
  userName: string;
  action: 'rag_query' | 'ticket_lookup' | 'incident_confirmed_create' | 'human_escalation' | 'feedback';
  summary: string;
  timestamp: string;
}

export interface AuditEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorRole: string;
  module: string;
  entityId: string;
  action: string;
  summary: string;
  beforeValue?: string;
  afterValue?: string;
}

export interface DailyTicketStat {
  day: string;
  opened: number;
  resolved: number;
}

export type PlanTierId = 'starter' | 'growth' | 'enterprise';
export type BillingInterval = 'monthly' | 'yearly';

export interface SubscriptionPlan {
  id: PlanTierId;
  name: string;
  audience: string;
  monthlyPriceUsd: number;
  yearlyPriceUsd: number;
  maxActiveAgents: number;
  maxMonthlyTickets: number;
  features: string[];
}

export interface WorkspaceSubscription {
  planId: PlanTierId;
  interval: BillingInterval;
  status: 'active' | 'trialing' | 'past_due';
  currentPeriodEnd: string;
  whopCustomerId: string;
  whopMembershipId?: string;
  whopMode: 'live' | 'sandbox';
  monthlyTicketsUsed: number;
}

export interface WorkspacePayload {
  organization: OrganizationSummary;
  availableOrganizations: Array<{id: string; name: string; slug: string}>;
  teams: string[];
  categories: string[];
  departments?: DepartmentRecord[];
  locations?: LocationRecord[];
  supportGroups?: SupportGroupRecord[];
  vendors?: VendorRecord[];
  businessCalendars?: BusinessCalendar[];
  slaEvents?: SlaEventRecord[];
  notifications?: NotificationItem[];
  aiLogs?: AiActivityLog[];
  invitations: OrganizationInvitation[];
  agents: Agent[];
  tickets: Ticket[];
  cannedResponses: CannedResponse[];
  automationRules: AutomationRule[];
  chatThreads: ChatThread[];
  inquiries: UserInquiry[];
  problems: ProblemRecord[];
  changes: ChangeRecord[];
  catalogItems: CatalogItem[];
  catalogRequests: CatalogRequest[];
  articles: KnowledgeArticle[];
  assets: AssetItem[];
  cmdbRelations: CmdbRelation[];
  slaPolicies: SlaPolicy[];
  permissionMatrix: PermissionMatrix;
  auditLog: AuditEntry[];
  dailyStats: DailyTicketStat[];
  plans: SubscriptionPlan[];
  subscription: WorkspaceSubscription;
}

export interface UserMembership {
  orgId: string;
  orgName: string;
  orgSlug: string;
  agentId: string;
  roleId: RoleId;
  role: string;
  team: string;
}

export type OAuthProvider = 'github' | 'google';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  memberships: UserMembership[];
}

export interface AuthStatusPayload {
  authenticated: boolean;
  user: AuthUser | null;
  demoWorkspaceClaimed: boolean;
  demoOrgName: string;
  oauthProviders?: {
    github: {configured: boolean};
    google: {configured: boolean};
  };
}
