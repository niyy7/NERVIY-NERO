# GitHub Copilot & External AI Guard — `niyy7/NERVIY-NERO`

**MANDATORY FIRST STEP**: Read [`../GITHUB_RULES_GUARD.md`](../GITHUB_RULES_GUARD.md) and [`../CLAUDE.md`](../CLAUDE.md) before proposing, committing, or running any Git/GitHub action.

Hard rules for account **`niyy7` (`Lipexniy7`)**:
1. Never run `rm -rf .git`, history rewrites, or `git push --force` / `--force-with-lease` on `main`.
2. Never impersonate a bot (`user.name`/`user.email`), never pass PATs/tokens in remote URLs or CLI args, and never create automated commit/push loops.
3. Never commit `.apk`, `.aab`, `.jks`, `.keystore`, `.env*`, large `.mp4`/`.pdf` media, or secrets.
4. Work on feature/fix branches (`feat/...` or `fix/...`), run `npm test` + `npm run lint`, and obtain explicit approval from the repository owner before merging into `main`.
5. Keep changes clean and portable across all app entry routes (`/`, `/niy`, `/niyy`, `/beta`, `/download/nexus`) so AI Studio Preview syncs identically with GitHub.
