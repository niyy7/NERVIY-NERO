# NERVIY-NERO — durable persistence migration

Status: **preparation only**. This document and the initial SQL schema do not switch the live app to PostgreSQL, provision a database, import user data, add Vercel environment variables, or deploy anything.

## What is ephemeral today

The current account store is synchronous JSON-file storage. In serverless deployments, `lib/accountsCore.js` chooses `os.tmpdir()/nexus-orion-data/nexus-accounts.json`; that directory is not a durable database across function instances or cold starts. The backup snapshot is written beside the same file, so it has the same limitation.

Other state is separate and also file-backed in serverless mode:

- `lib/flockCore.js`: FLOCK communities, posts, cosmetics/shop state.
- `lib/musicCore.js`: SoundCloud connections, playlists, play events and statistics.
- `lib/nerviyServionCore.js`: NERVIY/SERVION intelligence profile, milestones and audit material.
- `api/auth.js`: when `NEXUS_SESSION_SECRET` is absent, the signing secret is stored beside the account file; on serverless this is also under `/tmp`.

The current code has synchronous `readStore()` / `writeStore()` consumers in `api/auth.js`, `api/accounts.js`, `api/chat.js`, `api/flock.js`, `api/music.js` and `server.js`. Those call sites must be converted to awaited storage operations before the Neon store is activated. A direct path substitution from `/tmp` to a database would not be safe.

## Chosen database design

Use managed PostgreSQL through Neon. The initial schema is in `db/migrations/0001_durable_state.sql`.

The first migration keeps each existing domain document as a namespaced JSONB payload. This preserves current data shapes while the application is converted to asynchronous persistence:

| Namespace | Current source | Phase |
|---|---|---|
| `accounts` | `lib/accountsCore.js` | First: accounts, access state, session versions, VEYRA and reserve |
| `flock` | `lib/flockCore.js` | Next: communities, feed, inventory and store |
| `music` | `lib/musicCore.js` | Next: connections, playlists and playback rewards |
| `servion` | `lib/nerviyServionCore.js` | Next: intelligence profile, milestones and audit records |

Each namespace has a monotonically increasing `revision`. Every write must compare the revision it originally read and only commit if that revision is still current. If another request has already changed the state, the write must retry by reloading and reapplying a pure mutation, or return a conflict. It must never overwrite a newer revision with stale data.

For VEYRA purchases, transfers, rewards and administrative adjustments, the account update and its ledger entry must be committed atomically. A successful response must never be sent before the durable write commits. Idempotency keys must remain enforced after migration.

The eventual runtime adapter should use Neon's serverless driver. Use HTTP for one-shot queries and non-interactive operations; use a WebSocket-backed transaction/session only where conditional multi-step database work requires an interactive transaction. Do not expose the connection string to browser code.

## Required deployment setup

The Vercel account currently exposes projects linked to the old GitHub repository `Lipexniy/NEXUS-ORION`. No project linked to `niyy7/NERVIY-NERO` was found, and no Neon integration is currently installed. The ready `nexusorion` deployment is still sourced from the old repository. The `nexus-nero` and `nexus-neroy` projects currently report failed latest deployments.

Before enabling durable mode:

1. Link `niyy7/NERVIY-NERO` to the intended Vercel project. Do not repoint the old `nexusorion` project blindly; confirm which domain/app is intended for the new repository.
2. Install/connect Neon PostgreSQL to that exact project through Vercel Marketplace (or provision Neon directly and add its connection string as a protected server-side environment variable).
3. Configure `DATABASE_URL` as a server-only secret. Use the pooled connection URL for normal serverless traffic.
4. Configure a stable `NEXUS_SESSION_SECRET` as a server-only secret. Do not rely on a file in `/tmp` to sign sessions.
5. Keep durable mode disabled until the schema is applied and the import has been verified. Then enable `NEXUS_REQUIRE_DATABASE=1` so a missing database cannot silently fall back to ephemeral storage.

Never paste `DATABASE_URL`, session secrets, OAuth secrets, private keys or user exports into chat, source files, commit messages or client-side JavaScript.

## Data migration and rollout gates

1. Produce a local, access-controlled export from the actual existing account backup, if one is available. Do not assume the Vercel `/tmp` file still exists or is complete.
2. Inspect the export locally and verify account count, unique user IDs/emails/usernames, VEYRA balances, ledger entries, system reserve, invites and pending verification requests.
3. Back up the empty target database, import once, and verify row revision plus counts without printing passwords, tokens or private profile material.
4. Run tests for login/session renewal, password change and logout-all, profile updates, duplicate VEYRA idempotency keys, concurrent purchases/transfers, and rollback on failed writes.
5. Migrate FLOCK, Music and SERVION state. Cross-domain operations that mutate more than one namespace must use one database transaction or a durable outbox/reconciliation design.
6. Only then enable durable mode and deploy to a preview environment. Test that two separate function instances read the same state and that state survives a fresh deployment/cold start.
7. Keep the existing file backup read-only until post-deploy reconciliation is complete. Do not delete old data as part of the first deployment.

## Acceptance criteria

- No production account, session, balance or ledger write depends on `/tmp`.
- No stale write can silently replace a newer database revision.
- A VEYRA debit/credit and its ledger record are one atomic operation.
- A request cannot report success before the database commit succeeds.
- Missing database configuration in durable mode fails clearly instead of silently creating a new empty store.
- Backups and restore are verified before the old file path is retired.
