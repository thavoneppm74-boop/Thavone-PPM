# Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Default-Deny Baseline**: Any path not explicitly matched is denied (`allow read, write: if false;`).
2. **Verified Identity**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Role Integrity (Zero Self-Escalation)**: Users cannot self-assign `role`, `active`, or `permissions` in `/users/{userId}` unless they are the bootstrapped Owner (`thaprovcoor@gmail.com`) or their email matches an active `/invites/{inviteId}` record created by an Owner, and their created profile matches the invite's exact `role`, `active`, and `permissions`.
4. **Module RBAC Enforcement**: Every business collection (`rooms`, `equipment`, `tenants`, `contracts`, `bills`, `repairs`, `transactions`, `notifications`, `settings`) checks the actor's active role and granular module permission (`view`, `create`, `edit`, `delete`, `approve`, `settings`) from `/users/{request.auth.uid}`.
5. **Relational Integrity**: Equipment, contracts, bills, and repairs referencing `roomId` verify that `/rooms/{roomId}` exists on create; contracts referencing `tenantId` verify that `/tenants/{tenantId}` exists on create.
6. **Temporal & Author Integrity**: `createdByUid` / `sentByUid` / `actorUid` must equal `request.auth.uid` on create and remain immutable on update; `createdAt` must equal `request.time` on create and remain immutable on update; `updatedAt` must equal `request.time` on create and update.
7. **Terminal State Locking**: Closed bills (`billStatus == 'closed'`) and ended/early-terminated contracts (`status in ['ended', 'early_terminated', 'superseded']`) cannot be altered by non-Owners once terminal.
8. **Immutable Audit Logs**: `auditLogs` are append-only (`create` allowed for active staff with `actorUid == request.auth.uid`; `update` and `delete` strictly forbidden).
9. **Path & Size Hardening**: Every document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and every string and array enforces explicit `.size()` bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Email Spoof**: `{ auth: { uid: "u1", token: { email: "thaprovcoor@gmail.com", email_verified: false } } }` -> DENIED.
2. **Self-Assigned Owner Escalation**: Uninvited user attempts `create` on `/users/u2` with `{ role: "Owner", active: true }` -> DENIED.
3. **Privilege Escalation on Profile Update**: Staff user updates `/users/u2` changing `permissions` or `role` -> DENIED.
4. **Ghost / Shadow Field Injection**: Active staff sends `create` on `/rooms/r1` with extra key `isAdminOverride: true` -> DENIED (`hasOnly` check).
5. **Identity Spoofing on Create**: Active staff creates `/transactions/tx1` with `createdByUid: "otherUid"` -> DENIED.
6. **Client Timestamp Forgery**: Active staff creates `/bills/b1` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> DENIED.
7. **Orphaned Contract Create**: Staff creates `/contracts/c1` pointing to non-existent `roomId: "missingRoom"` -> DENIED (`exists` check).
8. **Closed Bill Tampering**: Non-Owner staff attempts to update `totalDue` on a bill with `billStatus == "closed"` -> DENIED.
9. **Resource Exhaustion / Oversized ID**: Attempt `create` at `/rooms/${"a".repeat(200)}` -> DENIED (`isValidId`).
10. **PII Blanket Read by Uninvited User**: Authenticated user with no `/users/{uid}` profile attempts `get` on `/tenants/t1` -> DENIED.
11. **Audit Log Tampering**: Active staff or Owner attempts `delete` or `update` on `/auditLogs/log1` -> DENIED.
12. **Unauthorized Role Mutation on Settings**: Technician attempts `update` on `/settings/tariffs` -> DENIED.
