# Política de Segurança — NERVIY-NERO (`niyy7/NERVIY-NERO`)

## 1. Conformidade GitHub (`niyy7`)
- Leia [`GITHUB_RULES_GUARD.md`](./GITHUB_RULES_GUARD.md).
- **Proibido**: `force-push`, apagamento de `.git`, autores bot fictícios, loops automáticos de commit, tokens em URL/CLI e commit de APKs ou gravações pesadas.
- O script `scripts/push-to-github.js` atua exclusivamente como verificador local somente-leitura.

## 2. Proteção de Credenciais e Variáveis de Ambiente
- **Nenhuma chave de API, segredo OAuth, token ou senha** deve ser armazenada no código-fonte ou enviada ao repositório.
- O arquivo `.gitignore` bloqueia `.env`, `.env.*` (mantendo apenas `.env.example`), `.data/`, `vendor/`, `android/bin/`, `android/keystore/`, `*.apk`, `*.jks`, `.aistudio/` e `.playwright-cli/`.
- Todas as chaves (`GEMINI_API_KEY`, `OPENAI_API_KEY`, `GOOGLE_MAPS_API_KEY`, `*_CLIENT_SECRET`, `NEXUS_SESSION_SECRET`, `NEXUS_ACCESS_CODE`, `NEXUS_CREATOR_PASSWORD`, `NEXUS_CREATOR_PIN1`, `NEXUS_CREATOR_PIN2`) permanecem exclusivamente no servidor (`process.env`).

## 3. Autenticação, Sessões, Vercel e CORS
- Sessões de usuário utilizam tokens assinados com HMAC-SHA256 em cookies `HttpOnly`, `SameSite=None`, `Secure` e `Partitioned` (em HTTPS) e/ou cabeçalho `Authorization: Bearer`, com verificação de `sessionVersion` no servidor.
- Senhas locais são armazenadas com `crypto.scryptSync` e salt aleatório individual por usuário.
- Fluxos OAuth (Google, GitHub, Discord) usam PKCE (`S256`) + `state` anti-CSRF validado no servidor e troca de código exclusivamente server-side.
- As rotas `/api/*` aplicam `lib/apiSecurity.js` sem wildcard CORS (`*`), bloqueando origens não autorizadas e protegendo `POST`/`DELETE` contra CSRF com validação de `Origin` / `Referer` / `Host`.
- O `vercel.json` bloqueia acesso público a arquivos internos (`/android/*`, `/scripts/*`, `/.data/*`, `/.github/*`, `server.js`, `package*.json`, `.env*`, testes `*.test.js`).

## 4. Conta Exclusiva do Criador & Aprendizado Anonimizado
- A conta exclusiva de Criador é vinculada no backend e nas regras do Firestore ao e-mail verificado **`fellipealvesdossantosreidelas@gmail.com`**.
- **NEXUS SERVION** (auto-construção, nota extrema de conformidade GitHub, conexão GitHub `niyy7`, gestão do Testador Humano de Bugs) exige validação server-side da conta verificada do Criador.
- Lições destiladas a partir de tarefas bem-sucedidas passam por anonimização e remoção automática de segredos (`sk-`, `ghp_`, `github_pat_`, `AIza`, tokens, e-mails) antes de ensinar a IA **NERVIY**.

## 5. Controles Recomendados no GitHub (`niyy7/NERVIY-NERO`)
1. Manter o repositório como **Privado** em `Settings > General`.
2. Ativar **Branch Protection Rules** na branch `main`: exigir Pull Request, bloquear `force-push` e bloquear exclusão da branch.
3. Manter **Dependabot alerts**, **Dependabot security updates**, **Secret scanning** e **Push protection** ativos em `Settings > Code security and analysis`.
4. Revisar colaboradores aplicando o princípio do **menor privilégio**.

## 6. Relato de Vulnerabilidades
Revogue imediatamente qualquer credencial exposta e reporte ao criador:
**fellipealvesdossantosreidelas@gmail.com**
