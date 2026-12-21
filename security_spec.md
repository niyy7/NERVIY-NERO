# Security Spec — NEXUS-ORION Cloud Persistence (`firestore.rules`)

## Data Invariants
1. `userProfiles/{userId}`: Accessible (`get`, `create`, `update`) strictly to the authenticated, email-verified owner (`request.auth.uid == userId && incoming().ownerId == request.auth.uid`) or verified Creator admin. Blanket `list` queries are denied.
2. `appConfig/globalRules`: Readable by authenticated email-verified users; writable strictly by the verified Creator (`request.auth.token.email == 'fellipealvesdossantosreidelas@gmail.com' && request.auth.token.email_verified == true` or verified admin doc).
3. `appConfig/launcherBrand`: Readable by authenticated email-verified users; writable strictly by the verified Creator.
4. `test/connection`: Read-only `get` connectivity probe; all writes denied.
5. Temporal Integrity: `createdAt == request.time` on `create` and immutable on `update`; `updatedAt == request.time` on both `create` and `update`.

## Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. Unauthenticated read of `userProfiles/uid_123`.
2. Authenticated non-owner `get` or `update` on another user's `userProfiles/victim_uid`.
3. Spoofed `ownerId` on create (`userId == callerUid`, `ownerId == 'other_uid'`).
4. Shadow field injection (`isCreator: true` or `role: 'creator'` added to `userProfiles/{uid}`).
5. `list` scraping query against `userProfiles`.
6. Non-verified email spoofing Creator email (`email_verified: false`) writing `appConfig/globalRules`.
7. Standard authenticated user modifying `appConfig/launcherBrand`.
8. Oversized string DoS (`displayName` > 80 chars or `avatarUrl` > 380000 chars).
9. Malformed ID injection (`userId` > 128 chars or containing `/`).
10. Client-forged `createdAt` or `updatedAt` timestamp bypassing `request.time`.
11. Mutating `ownerId` or `createdAt` during an `update` on `userProfiles/{uid}`.
12. Invalid `statusState` enum or malformed hex `bgColor` on `launcherBrand`.
