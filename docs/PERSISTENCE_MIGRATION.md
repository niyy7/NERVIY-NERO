# NERVIY-NERO — durable persistence migration

Status: **runtime integration in the branch; production cutover still blocked**. The branch contains the Prisma Postgres driver, revision-checked multi-namespace transactions, bridges for accounts/FLOCK/Music/SERVION plus AI Vault, Memory Evolution, agent tasks, app rules, feature schedule and OTA release metadata, and transactional wrappers for account/economy/agent/rules/update routes. The three-service topology is documented in [DATABASE_COMBO.md](./DATABASE_COMBO.md); Prisma is the only database source-of-truth integrated, while Upstash has an optional rate-limit adapter and Neon is a validation/staging role. This does not provision external databases, import user data, add Vercel environment variables, or deploy anything.

## What is ephemeral today

The current account store is synchronous JSON-file storage. In serverless deployments, `lib/accountsCore.js` chooses `os.tmpdir()/nexus-orion-data/nexus-accounts.json`; that directory is not a durable database across function instances or cold starts. The backup snapshot is written beside the same file, so it has the same limitation.

Other state is separate and also file-backed in serverless mode:

- `lib/flockCore.js`: FLOCK communities, posts, cosmetics/shop state.
- `lib/musicCore.js`: SoundCloud connections, playlists, play events and statistics.
- `lib/nerviyServionCore.js`: NERVIY/SERVION intelligence profile, milestones and audit material.
- `api/auth.js`: when `NEXUS_SESSION_SECRET` is absent, the signing secret is stored beside the account file; on serverless this is also under `/tmp`.

The code still exposes synchronous `readStore()` / `writeStore()` methods to existing domain modules. `lib/durableStateStore.js` uses `AsyncLocalStorage` so these functions read/write a request-scoped JSONB snapshot while an async PostgreSQL transaction is active. The adapter uses compare-and-swap revisions: a stale write aborts the whole transaction instead of overwriting newer state.

Branch integration now covers:

- `api/auth.js` and `api/accounts.js`: account/session/profile operations run inside an `accounts` transaction, and HTTP responses are buffered until commit.
- `api/flock.js`: account, FLOCK and Music snapshots are loaded together; purchases and missions that touch VEYRA plus FLOCK state commit atomically.
- `api/music.js`: account and Music snapshots are loaded together; SoundCloud playback rewards commit with the music event.
- `api/servion.js`: account and SERVION state use a single transaction.
- `api/nexus-agent.js`: account, encrypted AI Vault, Memory Evolution and persistent task/checkpoint state load under one transaction; the independent core-health probe stays outside it.
- `api/chat.js` loads accounts, AI Vault, feature schedule, app rules and Memory Evolution in one short snapshot transaction; quota debit, provider usage, collective insights and task checkpoints use separate short writes. No database transaction remains open during external model calls or SSE streaming.
- Upstash Redis has an optional atomic rate-limit adapter for the chat. It uses server-only REST credentials and falls back to the local limiter when not configured or unavailable.
- `api/system.js?action=app_rules`: creator app rules load/write under the account + app-rules transaction.
- `api/accounts.js`: OTA release publication and polling use the durable `ota_releases` namespace when durable mode is enabled.
- `aiVaultCore`, `nexusMemoryEvolution`, `nexusTaskEngine`, `appRulesCore` and `featureScheduleCore` now bridge their stores to namespaced durable snapshots; durable errors are not silently converted to empty stores.
- `api/chat.js`: user lookup and daily quota debit each use short account transactions before the AI response/stream begins; no database transaction is held open while the model generates a response.
- `system`, `maps`, `science`, `arvion`, `klyra`, `voice`, `nexus-agent` and MCP endpoints now resolve database-backed sessions asynchronously. The local Express LAN guard and preview-summary route use the same async/durable account context.

This is still branch-only. No API route is switched into durable mode until `NEXUS_REQUIRE_DATABASE=1` is set after provisioning, schema application, real-data import and review.

## Chosen database design

Use Prisma Postgres (managed PostgreSQL). The initial schema is in `db/migrations/0001_durable_state.sql`. The runtime uses the official raw-SQL driver `@prisma/ppg` (no Prisma ORM models are required). The driver uses the direct Prisma Postgres credential with host `db.prisma.io`, port `5432`, and `sslmode=require`; it communicates over Prisma's HTTP/WebSocket transport. Do not use the pooled host with this driver. The connection string must remain server-side.

The migrations keep each domain document as a namespaced JSONB payload. This preserves current data shapes while the application is converted to asynchronous persistence. Apply `0001_durable_state.sql`, then `0002_expand_durable_state_domains.sql`, then `0003_durable_ota_releases.sql`:

| Namespace | Current source | Phase |
|---|---|---|
| `accounts` | `lib/accountsCore.js` | First: accounts, access state, session versions, VEYRA and reserve |
| `flock` | `lib/flockCore.js` | Next: communities, feed, inventory and store |
| `music` | `lib/musicCore.js` | Next: connections, playlists and playback rewards |
| `servion` | `lib/nerviyServionCore.js` | Intelligence profile, milestones and audit material |\n| `ai_vault` | `lib/aiVaultCore.js` | Encrypted provider keys, custom provider settings and usage counters |\n| `memory_evolution` | `lib/nexusMemoryEvolution.js` | User memories, skill recipes, evaluations and experiments |\n| `tasks` | `lib/nexusTaskEngine.js` | Persistent task state and checkpoints |\n| `app_rules` | `lib/appRulesCore.js` | Creator-controlled global rules and content settings |\n| `feature_schedule` | `lib/featureScheduleCore.js` | Feature availability/release schedule |
| `ota_releases` | `lib/otaReleaseCore.js` | Durable client update notices and OTA publication metadata |

Each namespace has a monotonically increasing `revision`. Every write must compare the revision it originally read and only commit if that revision is still current. If another request has already changed the state, the write must retry by reloading and reapplying a pure mutation, or return a conflict. It must never overwrite a newer revision with stale data.

For VEYRA purchases, transfers, rewards and administrative adjustments, the account update and its ledger entry must be committed atomically. A successful response must never be sent before the durable write commits. Idempotency keys must remain enforced after migration.

The adapter is implemented in `lib/durableStateStore.js`. It expects `PRISMA_DIRECT_TCP_URL` (preferred) or `DATABASE_URL` to contain the direct Prisma Postgres connection string. It lazily loads `@prisma/ppg` and uses transactions for a set of namespaces. The driver automatically rolls back if the callback throws. Each dirty namespace is updated only when its stored revision still matches the revision read at transaction start; any conflict aborts all namespace changes in that transaction. The API wrapper in `lib/durableApi.js` buffers successful HTTP output and only flushes it after the database commit. On a conflict or storage failure it returns a generic 503, not a success response. The database client is created only on the server and never imported by browser code.

The bridge functions in the domain libraries preserve the existing file behavior when there is no durable transaction context and durable mode is off. In durable mode, `NEXUS_REQUIRE_DATABASE=1` makes an out-of-transaction read/write fail closed rather than silently falling back to `/tmp`. Chat uses short transactions for account authentication and quota updates so SSE streaming does not hold a database transaction open. Do not set this variable yet: a Prisma database must be provisioned, the schema applied, account and other required state imported, the stable session secret set, and all acceptance tests passed first.

## Required deployment setup

The Vercel account currently exposes projects linked to the old GitHub repository `Lipexniy/NEXUS-ORION`. No project linked to `niyy7/NERVIY-NERO` was found, and no Prisma Postgres integration/database is currently connected. The ready `nexusorion` deployment is still sourced from the old repository. The `nexus-nero` and `nexus-neroy` projects currently report failed latest deployments.

Before enabling durable mode:

1. Link `niyy7/NERVIY-NERO` to the intended Vercel project. Do not repoint the old `nexusorion` project blindly; confirm which domain/app is intended for the new repository.
2. Create/connect the Prisma Postgres primary on the Free plan, then copy its **direct** connection string from Prisma Console (Quick connect with connection pooling off). The optional Neon validation database and Upstash cache have separate responsibilities; see [DATABASE_COMBO.md](./DATABASE_COMBO.md).
3. Apply `db/migrations/0001_durable_state.sql`, `db/migrations/0002_expand_durable_state_domains.sql` and `db/migrations/0003_durable_ota_releases.sql` in the intended Prisma database. Add the direct string as the protected server-only Vercel variable `PRISMA_DIRECT_TCP_URL`. The driver accepts `DATABASE_URL` only when it is the direct Prisma host `db.prisma.io:5432`; do not provide the pooled URL to `@prisma/ppg`.
4. Configure a stable `NEXUS_SESSION_SECRET` as a server-only secret. Durable mode deliberately fails closed if this value is missing; it will not sign sessions using a file in `/tmp`.
5. Keep durable mode disabled until the remaining API handlers have been migrated, the schema is applied and the import is verified. Only then enable `NEXUS_REQUIRE_DATABASE=1` so missing or out-of-transaction database access fails closed.

Never paste `PRISMA_DIRECT_TCP_URL`, `DATABASE_URL`, session secrets, OAuth secrets, private keys or user exports into chat, source files, commit messages or client-side JavaScript.

## Free-plan limits to account for

Prisma Postgres Free currently includes 200,000 SQL operations/month, 2 GB storage and up to 50 databases, with no credit card and a fixed $0 spend cap. It does not include daily backups; point-in-time recovery is limited to 12 hours. Each SQL statement counts as an operation, so transaction-heavy request paths need measurement and operation budgets. The database can stop accepting queries after the included monthly operations are exhausted. These limits make Free suitable for initial development and a small beta, but they are not a substitute for an independent backup/export process.

## Scope still outside this first cutover

The expanded migrations now cover the ten namespaces listed above, but it does not make the whole NERVIY app durable. Remaining file-backed areas include System Manager state (general settings, app links and branding), Tool Registry audit/approval material, local ARVION/Bridge data and other module-specific stores not yet wrapped by a durable API transaction. These need separate inventories and explicit durability requirements before claiming the entire app is backed by PostgreSQL.

## Data migration and rollout gates

1. Produce a local, access-controlled export from the actual existing account backup, if one is available. Do not assume the Vercel `/tmp` file still exists or is complete.
2. Inspect the export locally and verify account count, unique user IDs/emails/usernames, VEYRA balances, ledger entries, system reserve, invites and pending verification requests.
3. Back up the empty target database, import once, and verify row revision plus counts without printing passwords, tokens or private profile material.
4. Run the updated route/adapter suite, then add and run integration tests against a real Prisma Postgres preview database for login/session renewal, password change and logout-all, profile updates, duplicate VEYRA idempotency keys, concurrent purchases/transfers, chat quota debit before streaming, revision conflicts, and rollback on failed writes.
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
