# OpslyDesk Enterprise ITSM — Firestore Security Specification

## 1. Data Invariants
1. **Master Tenant Gate**: Every workspace subcollection (`/workspaces/{orgId}/*`) requires verified membership in `/workspaces/{orgId}/members/{request.auth.uid}` and `request.auth.token.email_verified == true`.
2. **No Self-Assigned Privilege Escalation**: A user creating their own `/users/{uid}` or joining a workspace cannot assign themselves `super_admin` or `itsm_admin` unless creating a brand-new workspace they own (`workspaces/{orgId}.ownerUid == request.auth.uid`). Modifying `roleId` in `/workspaces/{orgId}/members/{uid}` is restricted strictly to `super_admin` / `itsm_admin` or bootstrapped admin.
3. **PII Isolation**: Email, phone, and private employee metadata live under `/users/{uid}/private/{docId}` readable only by the owner (`request.auth.uid == uid`) or platform admin.
4. **Resource-Level Scoping**:
   - Employees (`roleId == 'employee'`) can ONLY read tickets/serviceRequests where `requesterUid == request.auth.uid`, and can NEVER read other users' AI conversations, audit logs, or unapproved KB drafts.
   - Closed/cancelled tickets and approved/rejected changes are terminal-state locked against non-admin mutations.
   - Audit logs are append-only (`update` and `delete` always denied).
5. **Temporal & Schema Integrity**: Every `create` enforces `createdAt == request.time && updatedAt == request.time`; every `update` enforces `updatedAt == request.time` and immutable `createdAt`, `requesterUid`/`ownerUid`, and `id`. Every string/list enforces strict `.size()` bounds and `hasAll`/`hasOnly`.

## 2. "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated read** on `/workspaces/org-northstar/tickets/OPS-104`.
2. **Unverified email write** (`email_verified: false`) creating a ticket.
3. **Shadow field injection** on ticket create (`{ ...validTicket, isAdminOverride: true }`).
4. **Self-privilege escalation**: Employee updating `/workspaces/org-northstar/members/{uid}` with `{ roleId: 'super_admin' }`.
5. **ID Poisoning**: Creating `/workspaces/org-northstar/tickets/${'a'.repeat(500)}` (>128 chars or invalid chars).
6. **Cross-user PII snooping**: Non-owner reading `/users/otherUid/private/info`.
7. **Blanket list scraping**: Employee querying `/workspaces/org-northstar/tickets` without `requesterUid == request.auth.uid`.
8. **Identity spoofing**: Creating a ticket with `requesterUid: 'victim-uid'` != `request.auth.uid`.
9. **Terminal state bypass**: Non-admin updating a `closed` ticket back to `open`.
10. **Immutable field overwrite**: Updating `createdAt` or `requesterUid` on an existing ticket.
11. **Timestamp spoofing**: Creating a ticket with client-forged `createdAt: '1999-01-01T00:00:00Z'` instead of `request.time`.
12. **Audit log tampering**: Attempting `update` or `delete` on `/workspaces/org-northstar/auditLogs/AUD-9001`.
