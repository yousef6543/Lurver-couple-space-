# Security Specification — Syasya × Yousef Shared Space & Music Room

## 1. Data Invariants

1. **Private PII Isolation**: `/users/{userId}` contains `email` and is strictly readable and writable only by `request.auth.uid == userId` with a verified email (`email_verified == true`). No other authenticated user can read or list `/users`.
2. **Member-Only Room Access (Master Gate)**: A room document `/rooms/{roomId}` and all of its subcollections (`/rooms/{roomId}/members/{memberId}`, `/rooms/{roomId}/queue/{itemId}`) can only be read or mutated by authenticated verified users whose UID is in the parent room's `memberIds` array (bounded to `<= 20` members).
3. **Immutable Ownership & Creation Metadata**: `roomId`, `ownerId`, `joinCode`, `type`, and `createdAt` on `/rooms/{roomId}` are immutable after creation.
4. **Monotonic Playback Versioning**: On playback updates to `/rooms/{roomId}`, `incoming().playback.version` must strictly increase (`>= existing().playback.version`) and only `playback` and `updatedAt` may change.
5. **Non-Listable Invite Codes**: `/roomInvites/{joinCode}` permits exact-key `get` by verified signed-in users so a partner with the code can resolve the `roomId`, while `allow list: if false;` prevents code scraping.
6. **Strict Timestamp Integrity**: `createdAt`, `updatedAt`, `joinedAt`, `lastSeenAt`, and `addedAt` must equal `request.time`.
7. **Strict Schema & Size Boundaries**: Every string is bounded with `.size()`, every ID matches `^[a-zA-Z0-9_\-]+$`, every YouTube `videoId` matches `^[a-zA-Z0-9_\-]{11}$`, and no shadow/ghost keys are accepted.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Rejected)

1. **Unauthenticated Room Read**: `GET /rooms/room_1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Non-Member Room Read**: `GET /rooms/room_1` by `uid_outsider` not in `memberIds` -> `PERMISSION_DENIED`.
3. **Cross-User PII Read**: `GET /users/uid_syasya` by `uid_yousef` -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: `CREATE /rooms/room_2` where `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: `CREATE /rooms/room_2` with extra key `"isAdmin": true` -> `PERMISSION_DENIED`.
6. **Owner Spoofing**: `CREATE /rooms/room_2` with `ownerId: "uid_someone_else"` != `request.auth.uid` -> `PERMISSION_DENIED`.
7. **Immutable Owner Hijack**: `UPDATE /rooms/room_1` changing `ownerId` -> `PERMISSION_DENIED`.
8. **Playback Version Rollback / Value Poisoning**: `UPDATE /rooms/room_1` setting `playback.status: "hacked"` or `playback.version: -1` -> `PERMISSION_DENIED`.
9. **Queue Item Spoofing**: `CREATE /rooms/room_1/queue/item_1` with `addedByUid: "uid_other"` != `request.auth.uid` -> `PERMISSION_DENIED`.
10. **Invalid YouTube Video ID / Resource Poisoning**: `CREATE /rooms/room_1/queue/item_2` with `videoId: "javascript:alert(1)"` or 2KB `title` -> `PERMISSION_DENIED`.
11. **Invite Code Scraping**: `LIST /roomInvites` by any authenticated user -> `PERMISSION_DENIED`.
12. **Member Impersonation**: `UPDATE /rooms/room_1/members/uid_syasya` by `uid_yousef` -> `PERMISSION_DENIED`.
