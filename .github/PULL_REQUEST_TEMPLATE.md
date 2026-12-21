## Checklist Obrigatório de Conformidade (`niyy7/NERVIY-NERO`)

Antes de mesclar este PR na branch `main`, confirme todos os itens abaixo (ver [`GITHUB_RULES_GUARD.md`](../GITHUB_RULES_GUARD.md)):

- [ ] Li `GITHUB_RULES_GUARD.md` e `CLAUDE.md` antes de fazer alterações.
- [ ] Nenhum `force-push`, reescrita de histórico, limpeza de `.git` ou commit em loop foi realizado.
- [ ] Nenhum segredo (`GEMINI_API_KEY`, `GITHUB_PAT`, `AIza`, `sk-`, `ghp_`, `.env`) foi incluído no diff.
- [ ] Nenhum APK, keystore, `.aab`, `.zip`, `.mp4` ou PDF grande foi adicionado ao Git.
- [ ] Testes (`npm test`) e checagem (`npm run lint`) passaram localmente.
- [ ] Alterações compatíveis com todas as rotas (`/`, `/niy`, `/niyy`, `/beta`, `/download/nexus`).
