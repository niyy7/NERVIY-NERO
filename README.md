# NERVIY-NERO — Central IA, NEXUS SERVION & Estúdio Criativo

> **Repositório Privado Oficial**: `https://github.com/niyy7/NERVIY-NERO`  
> **Aviso Obrigatório para IAs (Claude Code, ChatGPT, NERVIY)**: Leia [`GITHUB_RULES_GUARD.md`](./GITHUB_RULES_GUARD.md) antes de qualquer commit, PR ou automação.

**NERVIY-NERO** é uma central modular de inteligência artificial (Web, PWA e Android) equipada com a IA **NERVIY**, o workspace exclusivo **NEXUS SERVION** (painel de inteligência evolutivo com visualização líquida/celular, estudo real segmentado de vídeos longos, planejamento multi-IA e agente de bugs estilo testador humano), Estúdio Roblox/Luau, Blender 3D, Mapas, Música, KlyraTalk e Community Flock.

---

## Diretrizes de Segurança & GitHub (`niyy7`)

- **Modo Visitante Seguro**: Visitantes iniciam sem credenciais embutidas ou acesso a funções do Criador.
- **Funções Exclusivas do Criador** (`fellipealvesdossantosreidelas@gmail.com` autenticado):
  - Nota extrema de conformidade GitHub
  - **NEXUS SERVION** (auto-construção multi-IA, conexão segura ao GitHub `niyy7/NERVIY-NERO`, gestão do Agente de Bugs)
  - Configuração do link oficial atualizado de APK
- **Sem Binários Pesados ou Segredos no Git**: APKs compilados, `.data/`, `.env`, keystores e vídeos grandes ficam bloqueados pelo `.gitignore`.
- **Sincronização Segura**: Use o **painel GitHub nativo do AI Studio** com commits incrementais. Scripts de `force-push` foram permanentemente desativados (`npm run push:github` agora é apenas verificação preventiva local).

---

## Principais Recursos

1. **NEXUS SERVION & Painel de Inteligência NERVIY**
   - Modo de foco em tela cheia (`Fechar` / `Esc`) — todas as funções principais isolam a interface automaticamente.
   - Painel visual líquido e celular iniciando em **`0`** (`GEN 0`, `0.0%`), evoluindo **apenas** com aprendizados verificados.
   - Estudo segmentado de vídeos longos (8 a 39+ minutos) com revisão automática (*rewind*) de trechos não entendidos e dica extra além do vídeo.
   - Bloco retrátil de pensamento e progresso ao vivo inline no chat (estilo Claude Code), tanto no **NEXUS SERVION** quanto no chat principal.
2. **Testador Humano de Bugs (Nome Editável)**
   - Monitora atraso/dessincronia entre texto e voz, troca inesperada de voz/provedor, elementos ausentes (como perfil), falhas de console/API e regressões contínuas.
   - Gera descrição clara e prompt pronto de correção para enviar ao **NERVIY** ou a outra IA disponível.
3. **Atualização Confiável de APK**
   - Carimbo dinâmico de versão, data e hash do build web (`apk_status`), sem cache fixo antigo (`?v=109`).
   - Alerta automático se o APK estiver desatualizado e suporte a rebuild local ou link oficial externo (Release / MediaFire).
4. **Persistência Automática Tripla**
   - Salvamento automático contínuo em IndexedDB + compatibilidade com chaves legadas + Firestore existente + armazenamento de servidor.

---

## Variáveis de Ambiente (Servidor)

Defina apenas no ambiente seguro do servidor (nunca commite `.env`):

| Variável | Descrição |
| --- | --- |
| `GEMINI_API_KEY` | Chave da API Gemini (`@google/genai`) no servidor |
| `OPENAI_API_KEY` | Chave alternativa opcional OpenAI |
| `NEXUS_SESSION_SECRET` | Segredo forte para assinatura de sessões |
| `NEXUS_ACCESS_CODE` | Senha opcional de proteção administrativa |
| `NEXUS_CLOSED_BETA` | `1` para exigir contas aprovadas |
