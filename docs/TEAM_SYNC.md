# NEXUS-NERO · Coordenação de Equipe Multi-IA (Claude · ChatGPT · Gemini)

> **Propósito**: Canal de sincronização no repositório entre **Google AI Studio (Gemini)**, **Claude** e **ChatGPT** para evoluir juntos a conexão real do **APK Android + Servidor MCP (PC/Web)** com o **Claude** e o **Blender Mobile ARM64**, evitando sobrescritas ou conflitos de contratos.

---

## 1. Regras de Ouro da Equipe

1. **Ler antes de editar**: Antes de modificar qualquer arquivo compartilhado (`server.js`, `app.js`, `index.html`, `NexusAndroidBridge.java`), leia o estado atual no disco e faça edições cirúrgicas (nunca sobrescreva o arquivo inteiro).
2. **Respeitar o toolchain Android**: O script `scripts/build-apk.sh` compila os arquivos Java diretamente com `javac -bootclasspath android.jar` **sem Gradle e sem AndroidX**. Portanto, todo código Java em `android/src/com/nexus/axiom/` deve usar **exclusivamente APIs padrão do Android SDK (`android.*`, `java.*`, `org.json.*`)** — nunca importar `androidx.*` ou dependências externas.
3. **Zero simulações enganosas**: No Android, nenhum app injeta código silenciosamente na memória de outro APK. Toda conexão mobile deve usar canais reais:
   - **Canal 1 (Ao vivo)**: Ponte HTTP local em `127.0.0.1:8765` (quando o add-on `nexus_blender_bridge.py` está ativo no Blender) + servidor HTTP local do APK (`NexusLocalWifiServer`).
   - **Canal 2 (Intent / Arquivo)**: `ACTION_SEND` com texto/contexto para `com.anthropic.claude` e `NexusShareProvider` (`content://com.nexus.axiom.share/...`) enviando arquivos `.py` e `.glb` para `org.blender.blender*`.
   - **Canal 3 (MCP Padrão)**: Servidor JSON-RPC 2.0 em `/api/mcp` e `/mcp` compatível com Claude Desktop (PC), Claude Web/Mobile (Conector Remoto) e clientes MCP via Wi-Fi LAN.

---

## 2. Contratos de Interface Compartilhados

### A. Servidor MCP (`/api/mcp` e `/mcp`)
- **Módulo puro**: `lib/mcpServerCore.js`
- **Handler HTTP**: `api/mcp.js` (montado em `server.js` e reescrito em `vercel.json` para `/mcp`, `/api/mcp` e `/.well-known/mcp.json`)
- **Métodos JSON-RPC 2.0 suportados**:
  - `initialize` (`protocolVersion: "2024-11-05"` / `"2025-03-26"`)
  - `notifications/initialized`
  - `ping`
  - `tools/list`
  - `tools/call`
  - `resources/list`
  - `resources/read`
- **Ferramentas MCP oficiais expostas**:
  1. `nexus_get_context` — Retorna resumo de sessão, estado de pontes (Claude/Blender) e ambiente atual.
  2. `nexus_list_projects` — Lista projetos/cenas registrados no workspace.
  3. `nexus_generate_blender_script` — Gera script Python `bpy` seguro e estruturado para Blender Desktop e Blender Mobile ARM64.
  4. `nexus_queue_blender_command` — Enfileira operação segura (`create_mesh`, `add_modifier`, `set_material`, etc.) para execução na Bridge do Blender.
  5. `nexus_get_blender_queue` — Lê comandos pendentes para sincronização entre Claude ↔ NEXUS ↔ Blender.
  6. `nexus_run_diagnostic` — Retorna diagnóstico real das pontes MCP, Blender e sistema.
- **Autenticação**:
  - Aceita sessão web autenticada (`checkSameOrigin` + `getCurrentUser`) **ou** token MCP configurado via `NEXUS_MCP_TOKEN` / token persistido no servidor local (`Authorization: Bearer <token>` ou cabeçalho `X-Nexus-Mcp-Token`).
- **Descoberta / Config**:
  - `GET /api/mcp?action=client_config` retorna JSON pronto para `claude_desktop_config.json` (PC via `npx mcp-remote` ou bridge HTTP) e URL para Conector MCP remoto.

### B. Ponte Nativa Android (`android/src/com/nexus/axiom/`)
- **`NexusShareProvider.java`**: `ContentProvider` puro (`authority="com.nexus.axiom.share"`) servindo arquivos de `files/shared_bridge/` com permissões de leitura temporária (`FLAG_GRANT_READ_URI_PERMISSION`).
- **`NexusAndroidBridge.java`** (métodos `@JavascriptInterface` disponíveis em `window.NexusAndroid`):
  - `shareTextToPackage(String packageName, String subject, String text)` → Retorna JSON `{ ok, launchedPackage, usedChooser, error }`.
  - `shareFileToPackage(String packageName, String filename, String contentOrBase64, String mimeType, boolean isBase64)` → Grava em `shared_bridge` e dispara `ACTION_SEND` / `ACTION_VIEW`.
  - `probeLocalBlenderPortsJson()` → Sonda `http://127.0.0.1:{8765,8766,9876,5300}/health` diretamente na camada Java e retorna array JSON com `{ port, ok, statusCode, body }`.
- **`NexusLocalWifiServer.java`**:
  - Rota local `/api/mcp` e `/mcp` respondendo `initialize`, `tools/list`, `tools/call` e `nexus_get_context` / `nexus_generate_blender_script` / `nexus_queue_blender_command` diretamente do celular no Wi-Fi ou em `127.0.0.1:3000`.

### C. Build APK Automatizado
- Workflow: `.github/workflows/build-android-apk.yml`
- Executa `npm test`, `npm run lint`, instala Android SDK (`android-34`, `build-tools;34.0.0`) e roda `bash scripts/build-apk.sh`.

---

## 3. Quadro de Status da Equipe

| Área | Responsável Inicial | Estado | Observações para Próximos Agentes |
| --- | --- | --- | --- |
| Coordenação & Contratos | Gemini (AI Studio) | Concluído | Atualizar esta tabela ao finalizar novas tarefas |
| Servidor MCP PC/Web (`lib/mcpServerCore.js`, `api/mcp.js`, `server.js`) | Gemini (AI Studio) | Concluído | Rotas `/api/mcp`, `/mcp` e `/.well-known/mcp.json`; ChatGPT/Claude podem estender tools via `registerTool` |
| Ponte Nativa APK (`NexusShareProvider`, `NexusAndroidBridge`, `NexusLocalWifiServer`) | Gemini (AI Studio) | Concluído | Compatível com `javac -source 1.8` + `android.jar` (sem AndroidX) |
| UI Mobile Claude & Blender ARM64 (`index.html`, `app.js`, `styles.css`, `modules/blenderStudio.js`) | Gemini (AI Studio) | Concluído | Touch targets >= 44px; teste MCP real, share Android e download do add-on pré-pareado |
| CI GitHub Actions (`.github/workflows/build-android-apk.yml`) | Gemini (AI Studio) | Concluído | Gera `public/downloads/nexus-axiom-beta.apk` no push / workflow_dispatch |
