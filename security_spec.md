# Security Specification — Syasya × Yousef Shared Space & Music Room

## 1. Data Invariants

1. **Private PII Isolation**: `/users/{userId}` contains `email` and is strictly readable and writable only by `request.auth.uid == userId` with a verified email (`email_verified == true`). No other authenticated user can read or list `/users`.
2. **Non-Listable Partner Directory (Zero Plaintext Email PII)**: `/pairDirectory/{lookupKey}` supports exact-key `get` by verified signed-in users using either `code_XXXX-XXXX` or `email_<sha256>`, never stores plaintext email addresses, and forbids `list` (`allow list: if false;`) to prevent user scraping. Only the owner (`uid == request.auth.uid`) can create, update, or delete their own directory entries.
3. **Strict 1-to-1 Couple Pairing**: `/pairs/{pairId}` links exactly 2 distinct UIDs (`memberUids.size() == 2 && memberUids[0] != memberUids[1]`). Only those 2 members can `get`, `list`, `update` (only `members`, `slotsByUid`, `updatedAt`), or `delete` the pair.
4. **Member-Isolated Couple Spaces & Floating Notes (Master Gate)**: `/coupleSpaces/{spaceId}` and `/coupleSpaces/{spaceId}/notes/{noteId}` are strictly restricted to their 1 (solo) or 2 (paired) verified members. Paired space creation requires `/pairs/{spaceId}` to exist with matching `memberUids`. Floating note content (`text`, `theme`, `media`) and deletion are author-only (`existing().authorUid == request.auth.uid`), while the partner may only update `layoutByPartner` and `visibilityByPartner`.
5. **Member-Only Room Access (Master Gate)**: `/rooms/{roomId}` and its subcollections (`/members/{memberId}`, `/queue/{itemId}`) are restricted to authenticated verified users in the parent room's `memberIds` array (bounded to `<= 20` members).
6. **Immutable Ownership & Creation Metadata**: `roomId`, `ownerId`, `joinCode`, `type`, `pairId`, `spaceId`, `createdByUid`, `authorUid`, and `createdAt` are immutable after creation.
7. **Monotonic Versioning**: Playback `version` on `/rooms/{roomId}` and space `version` on `/coupleSpaces/{spaceId}` must never decrease (`>= existing().version`).
8. **Non-Listable Invite Codes**: `/roomInvites/{joinCode}` permits exact-key `get` by verified signed-in users while `allow list: if false;` prevents code scraping.
9. **Strict Timestamp Integrity**: `createdAt`, `updatedAt`, `joinedAt`, `lastSeenAt`, and `addedAt` must equal `request.time`.
10. **Strict Schema & Size Boundaries**: Every string is bounded with `.size()`, every ID matches `^[a-zA-Z0-9_\-]+$`, every YouTube `videoId` matches `^[a-zA-Z0-9_\-]{11}$`, and no shadow/ghost keys are accepted.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Rejected)

1. **Unauthenticated Room or Couple Space Read**: `GET /rooms/room_1` or `GET /coupleSpaces/pair_1` with `auth == null` -> `PERMISSION_DENIED`.
2. **Non-Member Room or Couple Space Read**: `GET /coupleSpaces/pair_1` or `GET /pairs/pair_1` by `uid_outsider` not in `memberUids` -> `PERMISSION_DENIED`.
3. **Cross-User PII Read**: `GET /users/uid_syasya` by `uid_yousef` -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: `CREATE /pairs/pair_1` or `CREATE /rooms/room_2` where `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: `CREATE /users/uid_1`, `/pairs/pair_1`, `/coupleSpaces/solo_1`, or `/rooms/room_2` with extra key `"isAdmin": true` -> `PERMISSION_DENIED`.
6. **Owner / Author Spoofing**: `CREATE /pairDirectory/code_AAAA-BBBB` with `uid: "uid_other"` or `CREATE /coupleSpaces/pair_1/notes/n1` with `authorUid: "uid_other"` -> `PERMISSION_DENIED`.
7. **Immutable Membership / Owner Hijack**: `UPDATE /pairs/pair_1` changing `memberUids` or `UPDATE /rooms/room_1` changing `ownerId` -> `PERMISSION_DENIED`.
8. **Self-Pairing / Oversized Pair Creation**: `CREATE /pairs/pair_self` with `memberUids: ["uid_a", "uid_a"]` or 3 members -> `PERMISSION_DENIED`.
9. **Partner Content Tampering on Floating Notes**: `UPDATE /coupleSpaces/pair_1/notes/n1` by non-author modifying `text` or `media` -> `PERMISSION_DENIED`.
10. **Version Rollback / Value Poisoning**: `UPDATE /rooms/room_1` with invalid `videoId` / negative `version`, or `UPDATE /coupleSpaces/pair_1` with `version < existing().version` -> `PERMISSION_DENIED`.
11. **Directory & Invite Scraping**: `LIST /pairDirectory` or `LIST /roomInvites` or `LIST /coupleSpaces` by any authenticated user -> `PERMISSION_DENIED`.
12. **Member Impersonation**: `UPDATE /rooms/room_1/members/uid_syasya` by `uid_yousef` -> `PERMISSION_DENIED`.
