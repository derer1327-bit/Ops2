/**
 * Firestore Security Rules — Dirty Dozen Adversarial Verification Specification
 * Covers all 12 security payloads documented in security_spec.md.
 */
export const DIRTY_DOZEN_CASES = [
  {id: 1, name: 'Unauthenticated read on workspace ticket', expected: 'PERMISSION_DENIED'},
  {id: 2, name: 'Unverified email creating a ticket', expected: 'PERMISSION_DENIED'},
  {id: 3, name: 'Shadow field injection (isAdminOverride: true)', expected: 'PERMISSION_DENIED'},
  {id: 4, name: 'Employee self-escalation to super_admin on members doc', expected: 'PERMISSION_DENIED'},
  {id: 5, name: 'ID poisoning (>128 chars or invalid regex)', expected: 'PERMISSION_DENIED'},
  {id: 6, name: 'Cross-user PII snooping on /users/{uid}/private/info', expected: 'PERMISSION_DENIED'},
  {id: 7, name: 'Employee blanket list scraping without requesterUid filter', expected: 'PERMISSION_DENIED'},
  {id: 8, name: 'Ticket requesterUid spoofing on create', expected: 'PERMISSION_DENIED'},
  {id: 9, name: 'Non-admin reopening closed ticket (terminal state lock)', expected: 'PERMISSION_DENIED'},
  {id: 10, name: 'Immutable createdAt / requesterUid overwrite', expected: 'PERMISSION_DENIED'},
  {id: 11, name: 'Client-forged createdAt timestamp != request.time', expected: 'PERMISSION_DENIED'},
  {id: 12, name: 'Audit log modification or deletion', expected: 'PERMISSION_DENIED'},
];
