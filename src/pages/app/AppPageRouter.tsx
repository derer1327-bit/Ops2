import {PageTransition} from '../../components/MotionPrimitives';
import {normalizeEnterpriseRole} from '../../lib/rbac';
import type {AppRoute} from '../../lib/router';
import type {
  Agent,
  AssetItem,
  BillingInterval,
  CatalogItem,
  ChangeRecord,
  CmdbRelation,
  DepartmentRecord,
  KnowledgeArticle,
  LocationRecord,
  PageKey,
  PermissionAction,
  PlanTierId,
  ProblemRecord,
  RoleId,
  SlaPolicy,
  SupportGroupRecord,
  Ticket,
  TicketKind,
  TicketPriority,
  TicketStatus,
  UserInquiry,
  VendorRecord,
  WorkspacePayload,
} from '../../types/opsly';
import {AdminPage} from './AdminPage';
import {AiAssistantPage} from './AiAssistantPage';
import {ApprovalsPage} from './ApprovalsPage';
import {AssetsCmdbPage} from './AssetsCmdbPage';
import {AutomationPage} from './AutomationPage';
import {BillingPage} from './BillingPage';
import {CatalogPage} from './CatalogPage';
import {ChangesPage} from './ChangesPage';
import {ChatPage} from './ChatPage';
import {GovernancePage} from './GovernancePage';
import {IncidentsPage} from './IncidentsPage';
import {InquiriesPage} from './InquiriesPage';
import {KnowledgeBasePage} from './KnowledgeBasePage';
import {NotificationsPage} from './NotificationsPage';
import {OverviewPage} from './OverviewPage';
import {PortalPage} from './PortalPage';
import {ProblemsPage} from './ProblemsPage';
import {ProfilePage} from './ProfilePage';
import {ReportsPage} from './ReportsPage';
import {SlaPage} from './SlaPage';
import {TeamPage} from './TeamPage';
import {TicketsPage} from './TicketsPage';
import {WorkspaceDocsPage} from './WorkspaceDocsPage';

export interface WorkspacePageHandlers {
  onUpdateTicket: (id: string, patch: Partial<Ticket>) => Promise<void>;
  onEscalateTicket: (id: string, reason: string, targetTeam?: string) => Promise<void>;
  onReopenTicket: (id: string, reason: string) => Promise<void>;
  onLinkTickets: (id: string, relatedTicketId: string, markDuplicate?: boolean) => Promise<void>;
  onBulkUpdateTickets: (payload: {
    ids: string[];
    status?: TicketStatus;
    priority?: TicketPriority;
    assigneeId?: string | null;
    team?: string;
  }) => Promise<void>;
  onAddComment: (id: string, visibility: 'public' | 'internal', body: string) => Promise<void>;
  onToggleWatcher: (ticketId: string, agentId: string, action: 'add' | 'remove') => Promise<void>;
  onUploadAttachment: (
    ticketId: string,
    payload: {fileName: string; mimeType: string; base64Data: string; file?: File},
  ) => Promise<void>;
  onDownloadAttachment: (attId: string, fileName: string) => Promise<void>;
  onSubmitCsat: (ticketId: string, score: 1 | 2 | 3 | 4 | 5, note: string) => Promise<void>;
  onMergeTickets: (targetId: string, sourceIds: string[]) => Promise<void>;

  onStartChatThread: (payload: {
    participantName: string;
    participantEmail: string;
    department: string;
    topic: string;
    initialMessage: string;
  }) => Promise<string>;
  onSendChatMessage: (
    threadId: string,
    body: string,
    senderRole?: 'agent' | 'employee',
  ) => Promise<void>;
  onConvertChatToTicket: (
    threadId: string,
    opts: {kind: TicketKind; priority: TicketPriority; assigneeId: string | null},
  ) => Promise<void>;
  onResolveChatThread: (threadId: string, status: 'active' | 'resolved') => Promise<void>;

  onCreateInquiry: (payload: {
    senderName: string;
    senderEmail: string;
    department: string;
    channel: 'Web Portal' | 'Slack Bridge' | 'Email Intake';
    subject: string;
    message: string;
  }) => Promise<void>;
  onReplyInquiry: (id: string, reply: string) => Promise<void>;
  onConvertInquiry: (
    id: string,
    options: {kind: TicketKind; priority: TicketPriority; assigneeId: string | null},
  ) => Promise<string>;
  onUpdateInquiryState: (id: string, triageState: UserInquiry['triageState']) => Promise<void>;

  onCreateProblem: (payload: {
    title: string;
    description: string;
    priority: TicketPriority;
    rootCause: string;
    workaround: string;
    assetId: string | null;
  }) => Promise<void>;
  onUpdateProblem: (id: string, patch: Partial<ProblemRecord>) => Promise<void>;

  onCreateChange: (payload: {
    title: string;
    description: string;
    implementationPlan: string;
    rollbackPlan: string;
    impactAnalysis?: string;
    affectedServices?: string[];
    changeType: ChangeRecord['changeType'];
    risk: ChangeRecord['risk'];
    scheduledWindow: string;
    linkedProblemIds: string[];
    assetId: string | null;
  }) => Promise<void>;
  onUpdateChange: (id: string, patch: Partial<ChangeRecord>) => Promise<void>;
  onDecideChangeStage: (
    changeId: string,
    stageId: string,
    decision: 'approved' | 'rejected',
    note?: string,
  ) => Promise<void>;

  onCreateCatalogItem: (payload: Omit<CatalogItem, 'id'>) => Promise<void>;
  onCreateCatalogRequest: (payload: {
    catalogItemId: string;
    requesterName: string;
    department: string;
    formResponses: Record<string, string>;
    justification: string;
  }) => Promise<void>;
  onDecideCatalogStage: (
    reqId: string,
    stageId: string,
    decision: 'approved' | 'rejected',
  ) => Promise<void>;
  onToggleFulfilmentTask: (reqId: string, taskId: string, completed: boolean) => Promise<void>;

  onEvaluateSla: () => Promise<void>;
  onUpdatePolicy: (id: string, updates: Partial<SlaPolicy>) => Promise<void>;
  onCreateSlaCalendar: (payload: {
    name: string;
    timezone: string;
    startHour: number;
    endHour: number;
    workdays: number[];
  }) => Promise<void>;
  onAddHoliday: (calId: string, payload: {date: string; name: string}) => Promise<void>;
  onDeleteHoliday: (calId: string, holId: string) => Promise<void>;

  onCreateAsset: (payload: Omit<AssetItem, 'id'>) => Promise<void>;
  onUpdateAssetStatus: (id: string, status: AssetItem['status']) => Promise<void>;
  onTransferAsset: (
    id: string,
    payload: {
      employeeName: string;
      employeeEmail?: string;
      department: string;
      location: string;
      expectedReturnAt?: string;
      note?: string;
    },
  ) => Promise<void>;
  onReturnAsset: (id: string, location?: string) => Promise<void>;
  onLogAssetMaintenance: (
    id: string,
    payload: {summary: string; costUsd?: number; setMaintenanceStatus?: boolean},
  ) => Promise<void>;
  onAuditAsset: (id: string, location?: string, note?: string) => Promise<void>;
  onAddRelation: (payload: {
    sourceAssetId: string;
    targetAssetId: string;
    relationType: CmdbRelation['relationType'];
  }) => Promise<void>;
  onRemoveRelation: (id: string) => Promise<void>;

  onCreateArticle: (payload: {
    title: string;
    category: string;
    summary: string;
    content: string;
    tags?: string[];
    expiresAt?: string;
    status?: KnowledgeArticle['status'];
  }) => Promise<void>;
  onUpdateArticle: (id: string, patch: Partial<KnowledgeArticle>) => Promise<void>;
  onMarkHelpful: (id: string) => Promise<void>;

  onMarkNotificationRead: (id: string) => Promise<void>;
  onMarkAllNotificationsRead: () => Promise<void>;

  onCreateAutomationRule: (payload: {
    name: string;
    matchKeyword: string;
    matchCategory: string;
    matchKind: TicketKind | 'any';
    actionTeam: string;
    actionPriority?: TicketPriority;
    actionAssigneeId: string | null;
  }) => Promise<void>;
  onToggleAutomationRule: (id: string, enabled: boolean) => Promise<void>;
  onDeleteAutomationRule: (id: string) => Promise<void>;
  onCreateCannedResponse: (payload: {
    title: string;
    category: string;
    body: string;
  }) => Promise<void>;
  onDeleteCannedResponse: (id: string) => Promise<void>;

  onUpdateOrgSettings: (payload: {
    name?: string;
    timezone?: string;
    defaultLanguage?: 'en' | 'ar';
  }) => Promise<void>;
  onProvisionUser: (payload: {
    name: string;
    email: string;
    password?: string;
    roleId: RoleId;
    team: string;
    department?: string;
    location?: string;
    jobTitle?: string;
  }) => Promise<void>;
  onUpdateMemberRole: (agentId: string, roleId: RoleId) => Promise<void>;
  onDeleteMember: (agentId: string) => Promise<void>;
  onRevokeInvitation: (invId: string) => Promise<void>;
  onCreateDepartment: (payload: Omit<DepartmentRecord, 'id'>) => Promise<void>;
  onDeleteDepartment: (id: string) => Promise<void>;
  onCreateLocation: (payload: Omit<LocationRecord, 'id'>) => Promise<void>;
  onDeleteLocation: (id: string) => Promise<void>;
  onCreateSupportGroup: (payload: Omit<SupportGroupRecord, 'id'>) => Promise<void>;
  onDeleteSupportGroup: (id: string) => Promise<void>;
  onCreateVendor: (payload: Omit<VendorRecord, 'id'>) => Promise<void>;
  onDeleteVendor: (id: string) => Promise<void>;

  onCreateTeam: (name: string) => Promise<void>;
  onCreateCategory: (name: string) => Promise<void>;
  onCreateInvitation: (payload: {
    roleId: RoleId;
    team: string;
    invitedEmail?: string;
  }) => Promise<WorkspacePayload['invitations'][number]>;

  onTogglePermission: (
    roleId: RoleId,
    pageKey: PageKey,
    action: PermissionAction,
    value: boolean,
  ) => Promise<void>;

  onBillingCheckout: (planId: PlanTierId, interval: BillingInterval) => Promise<void>;
  onBillingPortal: () => Promise<void>;
  onToggleAgentSeat: (agentId: string, activeSeat: boolean) => Promise<void>;

  onUpdateProfile: (payload: {
    name: string;
    department: string;
    location: string;
    jobTitle: string;
    phone: string;
  }) => Promise<void>;
}

interface AppPageRouterProps {
  activeTab: PageKey;
  selectedTicketId: string | null;
  workspace: WorkspacePayload;
  activeAgent: Agent;
  activeRoleId: RoleId;
  wsConnected: boolean;
  canPerm: (page: PageKey, action: PermissionAction) => boolean;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
  loadWorkspace: (silent?: boolean) => Promise<void>;
  showToast: (msg: string) => void;
  navigate: (route: AppRoute) => void;
  openTicketInWorkspace: (ticketId: string) => void;
  onOpenNewTicket: () => void;
  onOpenJoinToken: (token: string) => void;
  handlers: WorkspacePageHandlers;
}

export function AppPageRouter({
  activeTab,
  selectedTicketId,
  workspace,
  activeAgent,
  activeRoleId,
  wsConnected,
  canPerm,
  apiFetch,
  loadWorkspace,
  showToast,
  navigate,
  openTicketInWorkspace,
  onOpenNewTicket,
  onOpenJoinToken,
  handlers,
}: AppPageRouterProps) {
  return (
    <PageTransition routeKey={`${activeTab}-${selectedTicketId || ''}`}>
      {activeTab === 'overview' && (
        <OverviewPage
          tickets={workspace.tickets}
          inquiries={workspace.inquiries}
          problems={workspace.problems}
          changes={workspace.changes}
          assets={workspace.assets}
          catalogRequests={workspace.catalogRequests}
          agents={workspace.agents}
          activeAgent={activeAgent}
          slaPolicies={workspace.slaPolicies}
          dailyStats={workspace.dailyStats}
          auditLog={workspace.auditLog}
          onSelectTicket={openTicketInWorkspace}
          onNavigateTab={(tab) => navigate({area: 'app', page: tab, ticketId: null})}
        />
      )}

      {activeTab === 'tickets' && (
        <TicketsPage
          teams={workspace.teams}
          categories={workspace.categories}
          tickets={workspace.tickets}
          agents={workspace.agents}
          assets={workspace.assets}
          articles={workspace.articles}
          cannedResponses={workspace.cannedResponses}
          slaPolicies={workspace.slaPolicies}
          auditLog={workspace.auditLog}
          activeAgent={activeAgent}
          isEmployeeViewer={normalizeEnterpriseRole(activeRoleId) === 'employee'}
          canCreate={canPerm('tickets', 'create')}
          canEdit={canPerm('tickets', 'edit')}
          canApprove={canPerm('tickets', 'approve')}
          selectedTicketId={selectedTicketId}
          onSelectTicket={(id) => navigate({area: 'app', page: 'tickets', ticketId: id})}
          onUpdateTicket={handlers.onUpdateTicket}
          onEscalateTicket={handlers.onEscalateTicket}
          onReopenTicket={handlers.onReopenTicket}
          onLinkTickets={handlers.onLinkTickets}
          onBulkUpdate={handlers.onBulkUpdateTickets}
          onAddComment={handlers.onAddComment}
          onToggleWatcher={handlers.onToggleWatcher}
          onUploadAttachment={handlers.onUploadAttachment}
          onDownloadAttachment={handlers.onDownloadAttachment}
          onSubmitCsat={handlers.onSubmitCsat}
          onMergeTickets={handlers.onMergeTickets}
          onOpenNewTicket={onOpenNewTicket}
        />
      )}

      {activeTab === 'incidents' && (
        <IncidentsPage
          tickets={workspace.tickets}
          agents={workspace.agents}
          slaPolicies={workspace.slaPolicies}
          auditLog={workspace.auditLog}
          onDownloadAttachment={handlers.onDownloadAttachment}
        />
      )}

      {activeTab === 'chat' && (
        <ChatPage
          threads={workspace.chatThreads}
          agents={workspace.agents}
          articles={workspace.articles}
          activeAgent={activeAgent}
          canCreate={canPerm('chat', 'create')}
          canEdit={canPerm('chat', 'edit')}
          canCreateTicket={canPerm('tickets', 'create')}
          wsConnected={wsConnected}
          onStartThread={handlers.onStartChatThread}
          onSendMessage={handlers.onSendChatMessage}
          onConvertToTicket={handlers.onConvertChatToTicket}
          onResolveThread={handlers.onResolveChatThread}
          onOpenTicket={openTicketInWorkspace}
        />
      )}

      {activeTab === 'inquiries' && (
        <InquiriesPage
          inquiries={workspace.inquiries}
          agents={workspace.agents}
          activeAgent={activeAgent}
          onCreateInquiry={handlers.onCreateInquiry}
          onReplyInquiry={handlers.onReplyInquiry}
          onConvertInquiry={handlers.onConvertInquiry}
          onUpdateInquiryState={handlers.onUpdateInquiryState}
          onOpenTicket={openTicketInWorkspace}
        />
      )}

      {activeTab === 'problems' && (
        <ProblemsPage
          problems={workspace.problems}
          agents={workspace.agents}
          assets={workspace.assets}
          canCreate={canPerm('problems', 'create')}
          canEdit={canPerm('problems', 'edit')}
          onCreateProblem={handlers.onCreateProblem}
          onUpdateProblem={handlers.onUpdateProblem}
          onOpenTicket={openTicketInWorkspace}
        />
      )}

      {activeTab === 'changes' && (
        <ChangesPage
          changes={workspace.changes}
          problems={workspace.problems}
          agents={workspace.agents}
          assets={workspace.assets}
          canCreate={canPerm('changes', 'create')}
          canEdit={canPerm('changes', 'edit')}
          canApprove={canPerm('changes', 'approve')}
          onCreateChange={handlers.onCreateChange}
          onUpdateChange={handlers.onUpdateChange}
          onDecideStage={handlers.onDecideChangeStage}
        />
      )}

      {activeTab === 'catalog' && (
        <CatalogPage
          catalogItems={workspace.catalogItems}
          catalogRequests={workspace.catalogRequests}
          activeAgent={activeAgent}
          canCreate={canPerm('catalog', 'create')}
          canEdit={canPerm('catalog', 'edit')}
          canApprove={canPerm('catalog', 'approve')}
          onCreateItem={handlers.onCreateCatalogItem}
          onCreateRequest={handlers.onCreateCatalogRequest}
          onDecideStage={handlers.onDecideCatalogStage}
          onToggleTask={handlers.onToggleFulfilmentTask}
        />
      )}

      {activeTab === 'portal' && (
        <PortalPage
          activeAgent={activeAgent}
          tickets={workspace.tickets}
          catalogItems={workspace.catalogItems}
          catalogRequests={workspace.catalogRequests}
          articles={workspace.articles}
          assets={workspace.assets}
          onNavigateTab={(tab) => navigate({area: 'app', page: tab, ticketId: null})}
          onSelectTicket={openTicketInWorkspace}
          onOpenNewTicket={onOpenNewTicket}
          onAddComment={handlers.onAddComment}
          onSubmitCsat={handlers.onSubmitCsat}
          onCreateCatalogRequest={handlers.onCreateCatalogRequest}
          onMarkHelpful={handlers.onMarkHelpful}
        />
      )}

      {activeTab === 'approvals' && (
        <ApprovalsPage
          catalogRequests={workspace.catalogRequests}
          changes={workspace.changes}
          articles={workspace.articles}
          canApproveCatalog={canPerm('catalog', 'approve')}
          canApproveChanges={canPerm('changes', 'approve')}
          canApproveKb={canPerm('kb', 'approve')}
          onDecideCatalogStage={handlers.onDecideCatalogStage}
          onDecideChangeStage={handlers.onDecideChangeStage}
          onApproveArticle={(id) => handlers.onUpdateArticle(id, {status: 'approved'})}
          onArchiveArticle={(id) => handlers.onUpdateArticle(id, {status: 'archived'})}
        />
      )}

      {activeTab === 'sla' && (
        <SlaPage
          tickets={workspace.tickets}
          slaPolicies={workspace.slaPolicies}
          businessCalendars={workspace.businessCalendars || []}
          slaEvents={workspace.slaEvents || []}
          teams={workspace.teams}
          canEditSla={canPerm('sla', 'edit') || canPerm('governance', 'edit')}
          onEvaluateSla={handlers.onEvaluateSla}
          onUpdatePolicy={handlers.onUpdatePolicy}
          onCreateCalendar={handlers.onCreateSlaCalendar}
          onAddHoliday={handlers.onAddHoliday}
          onDeleteHoliday={handlers.onDeleteHoliday}
          onOpenTicket={openTicketInWorkspace}
        />
      )}

      {activeTab === 'ai_assistant' && (
        <AiAssistantPage
          activeAgent={activeAgent}
          aiLogs={workspace.aiLogs || []}
          isStaffViewer={normalizeEnterpriseRole(activeRoleId) !== 'employee'}
          onApiFetch={apiFetch}
          onTicketCreated={(tk) => {
            loadWorkspace(true);
            showToast(`Created incident ${tk.ticketNumber || tk.id}`);
          }}
          onOpenTicket={openTicketInWorkspace}
        />
      )}

      {(activeTab === 'assets_cmdb' || activeTab === 'cmdb') && (
        <AssetsCmdbPage
          assets={workspace.assets}
          relations={workspace.cmdbRelations}
          tickets={workspace.tickets}
          problems={workspace.problems}
          changes={workspace.changes}
          auditLog={workspace.auditLog}
          canCreate={canPerm('assets_cmdb', 'create')}
          canEdit={canPerm('assets_cmdb', 'edit')}
          initialSubTab={activeTab === 'cmdb' ? 'cmdb' : 'assets'}
          onCreateAsset={handlers.onCreateAsset}
          onUpdateAssetStatus={handlers.onUpdateAssetStatus}
          onTransferAsset={handlers.onTransferAsset}
          onReturnAsset={handlers.onReturnAsset}
          onLogMaintenance={handlers.onLogAssetMaintenance}
          onAuditAsset={handlers.onAuditAsset}
          onAddRelation={handlers.onAddRelation}
          onRemoveRelation={handlers.onRemoveRelation}
          onOpenTicket={openTicketInWorkspace}
        />
      )}

      {activeTab === 'kb' && (
        <KnowledgeBasePage
          articles={workspace.articles}
          activeAgent={activeAgent}
          canApprove={canPerm('kb', 'approve')}
          onCreateArticle={handlers.onCreateArticle}
          onUpdateArticle={handlers.onUpdateArticle}
          onMarkHelpful={handlers.onMarkHelpful}
        />
      )}

      {activeTab === 'notifications' && (
        <NotificationsPage
          notifications={workspace.notifications || []}
          onMarkRead={handlers.onMarkNotificationRead}
          onMarkAllRead={handlers.onMarkAllNotificationsRead}
          onNavigateEntity={(page, entityId) =>
            navigate({
              area: 'app',
              page,
              ticketId: page === 'tickets' ? entityId || null : null,
            })
          }
        />
      )}

      {activeTab === 'automation' && (
        <AutomationPage
          rules={workspace.automationRules || []}
          cannedResponses={workspace.cannedResponses}
          tickets={workspace.tickets}
          teams={workspace.teams}
          categories={workspace.categories}
          agents={workspace.agents}
          canCreate={canPerm('automation', 'create')}
          canEdit={canPerm('automation', 'edit')}
          canApprove={canPerm('automation', 'approve')}
          onCreateRule={handlers.onCreateAutomationRule}
          onToggleRule={handlers.onToggleAutomationRule}
          onDeleteRule={handlers.onDeleteAutomationRule}
          onCreateCannedResponse={handlers.onCreateCannedResponse}
          onDeleteCannedResponse={handlers.onDeleteCannedResponse}
        />
      )}

      {activeTab === 'reports' && (
        <ReportsPage
          orgName={workspace.organization.name}
          tickets={workspace.tickets}
          agents={workspace.agents}
          changes={workspace.changes}
          problems={workspace.problems}
          assets={workspace.assets}
          slaPolicies={workspace.slaPolicies}
          auditLog={workspace.auditLog}
          canEvaluateSla={canPerm('reports', 'edit')}
          onEvaluateSla={handlers.onEvaluateSla}
          onOpenTicket={openTicketInWorkspace}
        />
      )}

      {activeTab === 'admin' && (
        <AdminPage
          organization={workspace.organization}
          activeAgent={activeAgent}
          agents={workspace.agents}
          tickets={workspace.tickets}
          changes={workspace.changes}
          invitations={workspace.invitations}
          departments={workspace.departments || []}
          locations={workspace.locations || []}
          supportGroups={workspace.supportGroups || []}
          vendors={workspace.vendors || []}
          teams={workspace.teams}
          auditLog={workspace.auditLog}
          plans={workspace.plans}
          subscription={workspace.subscription}
          canAdmin={canPerm('admin', 'edit')}
          onNavigateTab={(tab) => navigate({area: 'app', page: tab, ticketId: null})}
          onUpdateOrg={handlers.onUpdateOrgSettings}
          onProvisionUser={handlers.onProvisionUser}
          onUpdateMemberRole={handlers.onUpdateMemberRole}
          onToggleSeat={handlers.onToggleAgentSeat}
          onDeleteMember={handlers.onDeleteMember}
          onCreateInvitation={handlers.onCreateInvitation}
          onRevokeInvitation={handlers.onRevokeInvitation}
          onCreateDepartment={handlers.onCreateDepartment}
          onDeleteDepartment={handlers.onDeleteDepartment}
          onCreateLocation={handlers.onCreateLocation}
          onDeleteLocation={handlers.onDeleteLocation}
          onCreateSupportGroup={handlers.onCreateSupportGroup}
          onDeleteSupportGroup={handlers.onDeleteSupportGroup}
          onCreateVendor={handlers.onCreateVendor}
          onDeleteVendor={handlers.onDeleteVendor}
        />
      )}

      {activeTab === 'team' && (
        <TeamPage
          organization={workspace.organization}
          teams={workspace.teams}
          categories={workspace.categories}
          agents={workspace.agents}
          invitations={workspace.invitations}
          canCreate={canPerm('team', 'create')}
          canApproveInvites={canPerm('team', 'approve')}
          onCreateTeam={handlers.onCreateTeam}
          onCreateCategory={handlers.onCreateCategory}
          onCreateInvitation={handlers.onCreateInvitation}
          onOpenJoinToken={onOpenJoinToken}
        />
      )}

      {activeTab === 'governance' && (
        <GovernancePage
          permissionMatrix={workspace.permissionMatrix}
          slaPolicies={workspace.slaPolicies}
          auditLog={workspace.auditLog}
          activeRoleId={activeRoleId}
          canEditSla={canPerm('governance', 'edit')}
          canAdminPermissions={canPerm('governance', 'approve')}
          onTogglePermission={handlers.onTogglePermission}
          onUpdatePolicy={handlers.onUpdatePolicy}
        />
      )}

      {activeTab === 'billing' && (
        <BillingPage
          plans={workspace.plans}
          subscription={workspace.subscription}
          agents={workspace.agents}
          canEditSeats={canPerm('billing', 'edit')}
          canManageBilling={canPerm('billing', 'approve')}
          onCheckout={handlers.onBillingCheckout}
          onOpenPortal={handlers.onBillingPortal}
          onToggleSeat={handlers.onToggleAgentSeat}
        />
      )}

      {activeTab === 'profile' && (
        <ProfilePage
          activeAgent={activeAgent}
          activeRoleId={activeRoleId}
          organization={workspace.organization}
          onUpdateProfile={handlers.onUpdateProfile}
        />
      )}

      {activeTab === 'docs' && (
        <WorkspaceDocsPage
          embeddedInApp
          onNavigateModule={(page) => navigate({area: 'app', page, ticketId: null})}
        />
      )}
    </PageTransition>
  );
}
