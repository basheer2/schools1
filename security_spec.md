# Security Specification — Cloud Persistence Firestore Rules

## 1. Data Invariants
1. Every document in `/workspaces/{workspaceId}` MUST have a valid `workspaceId` (`^[a-zA-Z0-9_\-]+$`, max 128 chars), `ownerId == request.auth.uid` on create, `request.auth.token.email_verified == true`, and server timestamps (`createdAt == request.time`, `updatedAt == request.time`).
2. `ownerId` and `createdAt` are immutable after creation; updates MUST supply `updatedAt == request.time` and only affect allowlisted mutable fields.
3. Every subcollection document in `/workspaces/{workspaceId}/shards/{shardId}` MUST verify via `get()` that the parent workspace exists and belongs to `request.auth.uid` (or a verified bootstrapped admin), and `incoming().workspaceId == workspaceId`.
4. All `list` queries MUST evaluate `resource.data.ownerId == request.auth.uid || isAdmin()` at rule level (no client-delegated filtering).
5. All string fields enforce `.size()` bounds and all arrays enforce `.size()` caps.

## 2. Adversarial Payloads ("Dirty Dozen")
1. Unauthenticated read/write to `/workspaces/main` -> `PERMISSION_DENIED`.
2. Unverified email (`email_verified: false`) claiming admin email -> `PERMISSION_DENIED`.
3. Cross-user workspace read/list where `resource.data.ownerId != request.auth.uid` -> `PERMISSION_DENIED`.
4. Create `/workspaces/{id}` spoofing `ownerId` to another UID -> `PERMISSION_DENIED`.
5. Create `/workspaces/{id}` with extra shadow field (`isSuperAdmin: true`) -> `PERMISSION_DENIED`.
6. Create `/workspaces/../../etc` with invalid path variable -> `PERMISSION_DENIED`.
7. Update changing immutable `ownerId` or `createdAt` -> `PERMISSION_DENIED`.
8. Update omitting `updatedAt == request.time` or spoofing client timestamp -> `PERMISSION_DENIED`.
9. Create `/workspaces/{id}/shards/s1` when parent workspace does not exist -> `PERMISSION_DENIED`.
10. Create shard with mismatched `workspaceId` (`incoming().workspaceId != workspaceId`) -> `PERMISSION_DENIED`.
11. Resource poisoning with oversized `workspaceName` (> 160 chars) or oversized `revokedTokenIds` (> 500) -> `PERMISSION_DENIED`.
12. Blanket `list` on `/workspaces` without ownership restriction -> `PERMISSION_DENIED`.
