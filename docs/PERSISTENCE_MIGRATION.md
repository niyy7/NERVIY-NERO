# NERVIY-NERO — durable persistence migration

Status: **adapter foundation only**. The branch now contains a Prisma Postgres driver adapter, revision-checked multi-namespace transactions, and bridges from the four synchronous domain stores into an active transaction context. No API handler has been switched to that context yet. This does not provision a database, import user data, add Vercel environment variables, or deploy anything.

## What is ephemeral today

The current account store is synchronous JSON-file storage. In serverless deployments, `lib/accountsCore.js` chooses `os.tmpdir()/nexus-orion-data/nexus-accounts.json`; that directory is not a durable database across function instances or cold starts. The backup snapshot is written beside the same file, so it has the same limitation.

Other state is separate and also file-backed in serverless mode:

- `lib/flockCore.js`: FLOCK communities, posts, cosmetics/shop state.
- `lib/musicCore.js`: SoundCloud connections, playlists, play events and statistics.
- `lib/nerviyServionCore.js`: NERVIY/SERVION intelligence profile, milestones and audit material.
- `api/auth.js`: when `NEXUS_SESSION_SECRET` is absent, the signing secret is stored beside the account file; on serverless this is also under `/tmp`.

The current code has synchronous `readStore()` / `writeStore()` consumers in `api/auth.js`, `api/accounts.js`, `api/chat.js`, `api/flock.js`, `api/music.js`, `api/servion.js` and `server.js`. The new `lib/durableStateStore.js` uses `AsyncLocalStorage` so these existing synchronous domain functions can read/write a request-scoped state snapshot while an async PostgreSQL transaction is active. The adapter uses compare-and-swap revisions: a stale write aborts the whole transaction instead of overwriting newer state. The domain bridges are in place for accounts, FLOCK, Music and SERVION, but the API handlers have not yet been wrapped in durable transactions. The migration is therefore not active. A direct path substitution from `/tmp` to a database would not be safe.

## Chosen database design

Use Prisma Postgres (managed PostgreSQL). The initial schema is in `db/migrations/0001_durable_state.sql`. The runtime uses the official raw-SQL driver `@prisma/ppg` (no Prisma ORM models are required). The driver uses the direct Prisma Postgres credential with host `db.prisma.io`, port `5432`, and `sslmode=require`; it communicates over Prisma's HTTP/WebSocket transport. Do not use the pooled host with this driver. The connection string must remain server-side.

The first migration keeps each existing domain document as a namespaced JSONB payload. This preserves current data shapes while the application is converted to asynchronous persistence:

| Namespace | Current source | Phase |
|---|---|---|
| `accounts` | `lib/accountsCore.js` | First: accounts, access state, session versions, VEYRA and reserve |
| `flock` | `lib/flockCore.js` | Next: communities, feed, inventory and store |
| `music` | `lib/musicCore.js` | Next: connections, playlists and playback rewards |
| `servion` | `lib/nerviyServionCore.js` | Next: intelligence profile, milestones and audit records |

Each namespace has a monotonically increasing `revision`. Every write must compare the revision it originally read and only commit if that revision is still current. If another request has already changed the state, the write must retry by reloading and reapplying a pure mutation, or return a conflict. It must never overwrite a newer revision with stale data.

For VEYRA purchases, transfers, rewards and administrative adjustments, the account update and its ledger entry must be committed atomically. A successful response must never be sent before the durable write commits. Idempotency keys must remain enforced after migration.

The initial adapter is implemented in `lib/durableStateStore.js`. It expects `PRISMA_DIRECT_TCP_URL` (preferred) or `DATABASE_URL` to contain the direct Prisma Postgres connection string. It lazily loads `@prisma/ppg` and uses interactive transactions for a set of namespaces. The driver automatically rolls back if the callback throws. Each dirty namespace is updated only when its stored revision still matches the revision read at transaction start; any conflict aborts all namespace changes in that transaction. The database client is created only on the server and never imported by browser code.

The bridge functions in the domain libraries preserve the existing file behavior when there is no durable transaction context. In durable mode, `NEXUS_REQUIRE_DATABASE=1` makes an out-of-transaction read/write fail closed rather than silently falling back to `/tmp`. Do not set this variable yet: the route wrappers and async request flow are still to be migrated.

## Required deployment setup

The Vercel account currently exposes projects linked to the old GitHub repository `Lipexniy/NEXUS-ORION`. No project linked to `niyy7/NERVIY-NERO` was found, and no Prisma Postgres integration/database is currently connected. The ready `nexusorion` deployment is still sourced from the old repository. The `nexus-nero` and `nexus-neroy` projects currently report failed latest deployments.

Before enabling durable mode:

1. Link `niyy7/NERVIY-NERO` to the intended Vercel project. Do not repoint the old `nexusorion` project blindly; confirm which domain/app is intended for the new repository.
2. Create/connect a Prisma Postgres database on the Free plan, then copy its **direct** connection string from Prisma Console (Quick connect with connection pooling off).
3. Add that string as the protected server-only Vercel variable `PRISMA_DIRECT_TCP_URL`. The driver accepts `DATABASE_URL` only when it is the direct Prisma host `db.prisma.io:5432`; do not provide the pooled URL to `@prisma/ppg`.
4. Configure a stable `NEXUS_SESSION_SECRET` as a server-only secret. Do not rely on a file in `/tmp` to sign sessions.
5. Keep durable mode disabled until the remaining API handlers have been migrated, the schema is applied and the import is verified. Only then enable `NEXUS_REQUIRE_DATABASE=1` so missing or out-of-transaction database access fails closed.

Never paste `PRISMA_DIRECT_TCP_URL`, `DATABASE_URL`, session secrets, OAuth secrets, private keys or user exports into chat, source files, commit messages or client-side JavaScript.

## Free-plan limits to account for

Prisma Postgres Free currently includes 200,000 SQL operations/month, 2 GB storage and up to 50 databases, with no credit card and a fixed $0 spend cap. It does not include daily backups; point-in-time recovery is limited to 12 hours. Each SQL statement counts as an operation, so transaction-heavy request paths need measurement and operation budgets. The database can stop accepting queries after the included monthly operations are exhausted. These limits make Free suitable for initial development and a small beta, but they are not a substitute for an independent backup/export process.

## Data migration and rollout gates

1. Produce a local, access-controlled export from the actual existing account backup, if one is available. Do not assume the Vercel `/tmp` file still exists or is complete.
2. Inspect the export locally and verify account count, unique user IDs/emails/usernames, VEYRA balances, ledger entries, system reserve, invites and pending verification requests.
3. Back up the empty target database, import once, and verify row revision plus counts without printing passwords, tokens or private profile material.
4. Finish wiring the route handlers to the adapter (including chat's streamed responses and quota writes), then run tests for login/session renewal, password change and logout-all, profile updates, duplicate VEYRA idempotency keys, concurrent purchases/transfers, revision conflicts, and rollback on failed writes.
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
