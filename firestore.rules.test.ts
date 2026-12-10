/**
 * Phase 0 Dirty Dozen Security Rule Verification Matrix
 * Documents and verifies expected PERMISSION_DENIED outcomes against firestore.rules.
 */

export interface SecurityTestCase {
  id: string;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: {
    uid: string;
    email: string;
    emailVerified: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_PAYLOADS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Unverified Email Spoof',
    operation: 'create',
    path: 'rooms/room_01',
    auth: { uid: 'u1', email: 'thaprovcoor@gmail.com', emailVerified: false },
    payload: { room: '01', roomType: 'Standard', deleted: false, createdByUid: 'u1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    name: 'Self-Assigned Owner Escalation',
    operation: 'create',
    path: 'users/u2',
    auth: { uid: 'u2', email: 'attacker@gmail.com', emailVerified: true },
    payload: { uid: 'u2', email: 'attacker@gmail.com', displayName: 'Hacker', role: 'Owner', active: true, permissions: {} },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    name: 'Privilege Escalation on Profile Update',
    operation: 'update',
    path: 'users/u2',
    auth: { uid: 'u2', email: 'staff@gmail.com', emailVerified: true },
    payload: { role: 'Owner', permissions: { settings: { edit: true } } },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    name: 'Ghost Shadow Field Injection',
    operation: 'create',
    path: 'rooms/room_99',
    auth: { uid: 'staff_1', email: 'staff@gmail.com', emailVerified: true },
    payload: { room: '99', roomType: 'Standard', deleted: false, createdByUid: 'staff_1', isAdminOverride: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    name: 'Identity Spoofing on Create',
    operation: 'create',
    path: 'transactions/tx_1',
    auth: { uid: 'staff_1', email: 'staff@gmail.com', emailVerified: true },
    payload: { date: '2026-11-26', type: 'income', category: 'ຄ່າເຊົ່າ', amount: 100000, paymentStatus: 'paid', deleted: false, createdByUid: 'other_uid' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: 'bills/bill_1',
    auth: { uid: 'staff_1', email: 'staff@gmail.com', emailVerified: true },
    payload: { roomId: 'room_01', room: '01', month: '2026-11', periodFrom: '2026-11-01', periodTo: '2026-12-01', totalDue: 1000000, totalPaid: 0, balance: 1000000, billStatus: 'draft', deleted: false, createdByUid: 'staff_1', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    name: 'Orphaned Contract Create',
    operation: 'create',
    path: 'contracts/c_orphan',
    auth: { uid: 'staff_1', email: 'staff@gmail.com', emailVerified: true },
    payload: { roomId: 'nonexistent_room', room: '999', tenantId: 't_1', tenantName: 'Test', moveIn: '2026-11-01', durationMonths: 6, moveOut: '2027-05-01', rent: 1000000, netRent: 1000000, status: 'active', deleted: false, createdByUid: 'staff_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    name: 'Closed Bill Tampering by Non-Owner',
    operation: 'update',
    path: 'bills/bill_closed',
    auth: { uid: 'staff_1', email: 'staff@gmail.com', emailVerified: true },
    payload: { totalDue: 0, balance: 0 },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    name: 'Resource Exhaustion Oversized ID',
    operation: 'create',
    path: `rooms/${'a'.repeat(200)}`,
    auth: { uid: 'staff_1', email: 'staff@gmail.com', emailVerified: true },
    payload: { room: '01', roomType: 'Standard', deleted: false, createdByUid: 'staff_1' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    name: 'PII Blanket Read by Uninvited User',
    operation: 'get',
    path: 'tenants/tenant_1',
    auth: { uid: 'outsider', email: 'outsider@gmail.com', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    name: 'Audit Log Tampering',
    operation: 'delete',
    path: 'auditLogs/log_1',
    auth: { uid: 'owner_1', email: 'thaprovcoor@gmail.com', emailVerified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    name: 'Unauthorized Settings Mutation by Technician',
    operation: 'update',
    path: 'settings/tariffs',
    auth: { uid: 'tech_1', email: 'tech@gmail.com', emailVerified: true },
    payload: { rentRate: 1 },
    expected: 'PERMISSION_DENIED',
  },
];
