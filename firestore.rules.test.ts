/**
 * Phase 0 Security TDD Verification — "Dirty Dozen" Payloads
 * Validates that AgriStock Firestore rules reject every adversarial payload.
 */

export interface MockAuthContext {
  uid: string;
  email: string;
  email_verified: boolean;
}

export interface DirtyDozenCase {
  id: number;
  name: string;
  path: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  auth: MockAuthContext | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated write to sites',
    path: '/sites/site_1',
    operation: 'create',
    auth: null,
    payload: { id: 'site_1', ownerId: 'anon', collectionKey: 'sites' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified email admin spoof',
    path: '/sites/site_1',
    operation: 'get',
    auth: { uid: 'spoof_1', email: 'khariskhan054@gmail.com', email_verified: false },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Owner spoofing on create',
    path: '/sites/site_1',
    operation: 'create',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { id: 'site_1', ownerId: 'uid_B', collectionKey: 'sites' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow / ghost field injection',
    path: '/productions/prd_1',
    operation: 'create',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { id: 'prd_1', ownerId: 'uid_A', collectionKey: 'productions', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Cross-tenant read / PII leak',
    path: '/organisations/org_1',
    operation: 'get',
    auth: { uid: 'uid_B', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Path ID poisoning',
    path: '/sites/..bad..id..',
    operation: 'create',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { id: '..bad..id..', ownerId: 'uid_A', collectionKey: 'sites' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Resource exhaustion (>200 char label)',
    path: '/sites/site_1',
    operation: 'update',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { label: 'X'.repeat(5000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable field tampering (ownerId / createdAt)',
    path: '/pertes/prt_1',
    operation: 'update',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { ownerId: 'uid_B', createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client timestamp forgery on create',
    path: '/prix/prx_1',
    operation: 'create',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { id: 'prx_1', ownerId: 'uid_A', collectionKey: 'prix', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Collection key mismatch',
    path: '/productions/prd_1',
    operation: 'create',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { id: 'prd_1', ownerId: 'uid_A', collectionKey: 'sites' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Orphaned workspace sub-record write',
    path: '/workspaces/nonexistent_ws/records/rec_1',
    operation: 'create',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { id: 'rec_1', workspaceId: 'nonexistent_ws', ownerId: 'uid_A', collectionKey: 'sites' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Privilege escalation on /admins/{uid}',
    path: '/admins/uid_A',
    operation: 'create',
    auth: { uid: 'uid_A', email: 'a@example.com', email_verified: true },
    payload: { uid: 'uid_A', role: 'admin' },
    expected: 'PERMISSION_DENIED',
  },
];
