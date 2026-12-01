# AgriStock Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every path not explicitly matched is denied (`match /{document=**} { allow read, write: if false; }`).
2. **Verified Identity**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
3. **Strict Ownership & PII Isolation**: Every canonical AgriStock collection document (`sites`, `productions`, `organisations`, `pertes`, `prix`, `formations`, `alertes`, `journal`, `dictionnaire`, `kobo_forms`, `kobo_submissions`, `kobo_answers`) and every `workspaces/{workspaceId}` document belongs to an `ownerId == request.auth.uid` (or bootstrapped verified admin). Blanket `isSignedIn()` reads or lists are strictly forbidden.
4. **Master Gate & Relational Sync**: Every sub-collection record under `/workspaces/{workspaceId}/records/{recordId}` MUST verify via `exists()` and `get()` that the parent `/workspaces/{workspaceId}` exists and is owned by `request.auth.uid` (and `incoming().workspaceId == workspaceId`).
5. **Anti-Update-Gap & Strict Keys**: Every `create` verifies `keys().hasAll(...) && keys().hasOnly(...)`; every `update` starts with `isValid[Entity](incoming())`, locks immutable fields (`id`, `ownerId`, `collectionKey`, `createdAt`), and restricts mutations via `incoming().diff(existing()).affectedKeys().hasOnly(...)`.
6. **Temporal Integrity**: `createdAt == request.time` on create; `updatedAt == request.time` on create and update.
7. **Path Variable Hardening & Resource Bounds**: Single-doc operations validate `isValidId(docId)` (`^[a-zA-Z0-9_\-]+$`, max 128 chars) and enforce `.size()` limits on every string field.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: `request.auth == null` writing to `/sites/site_1`.
2. **Unverified Email Admin Spoof**: `email == 'khariskhan054@gmail.com'`, `email_verified == false` attempting read/write.
3. **Owner Spoofing on Create**: User `uid_A` creating `/sites/site_1` with `ownerId: 'uid_B'`.
4. **Shadow / Ghost Field Injection**: Creating `/productions/prd_1` with an extra key `isAdmin: true` or `isVerified: true`.
5. **Cross-Tenant Read / PII Leak**: User `uid_B` calling `get` or `list` on `/organisations/org_1` owned by `uid_A`.
6. **ID Poisoning**: Creating `/sites/..bad..id..` or an ID > 128 chars.
7. **Resource Exhaustion (1MB String)**: Updating `label` on `/sites/site_1` with a 5,000-character string (`size() > 200`).
8. **Immutable Field Tampering**: Updating `ownerId` or `createdAt` or `collectionKey` on an existing `/pertes/prt_1`.
9. **Client Timestamp Forgery**: Creating `/prix/prx_1` with a backdated `createdAt` (`!= request.time`).
10. **Collection Key Mismatch**: Writing `collectionKey: 'sites'` into `/productions/prd_1`.
11. **Orphaned Workspace Sub-Record**: Creating `/workspaces/nonexistent_ws/records/rec_1` when parent workspace does not exist or belongs to another user.
12. **Privilege Escalation on Admins Collection**: Any user attempting to write `/admins/{uid}` with `{ uid, role: 'admin' }`.
