# NEXUS AXIOM — Auditoria Técnica Honesta de Capacidades & Ambiente

Este documento registra a auditoria real do repositório, do runtime disponível neste servidor e das fronteiras entre o que já executa imediatamente, o que depende de serviços/hardware do usuário e o que está explicitamente fora de alcance sem mentiras ou simulações enganosas.

---

## 1. Inventário Real do Ambiente Atual

| Componente | Estado Observado | Observação Técnica |
|---|---|---|
| **Node.js & npm** | `v22.24.0` / `npm 10.9.9` | Disponível em runtime para Express (`server.js`), testes (`node --test`) e TypeScript via `tsx`. |
| **Python 3** | `3.11.2` | Disponível no servidor para validação sintática de scripts (`py_compile`) e testes do add-on Blender. |
| **SDK `@google/genai`** | `^3.6.1` | Instalado; suporta `models.generateContent` / `interactions` no servidor com `GEMINI_API_KEY`. |
| **Three.js / WebGL** | `^0.187.0` | Ativo no navegador para Sistema Solar 3D, Globo Terrestre e ARVION 3D Studio. |
| **Docker / PostgreSQL** | **Ausente no container web** | `docker` e daemon PostgreSQL não rodam no sandbox do AI Studio; fornecidos em `/nexus-core` para execução local ou em VM Oracle Cloud Ampere A1 (ARM64 gratuita). |
| **Blender Desktop (`bpy`)** | **Ausente no servidor web** | O aplicativo Blender desktop fica no PC do usuário. A integração usa o add-on Python real (`tools/blender-addon/nexus_blender_bridge.py`) + ponte autenticada. |
| **Android SDK / `javac`** | **Ausente neste container** | Os fontes Java nativos (`/android/src/com/nexus/axiom/*.java`) e `scripts/build-apk.sh` existem e são atualizados; a compilação `.apk` exige Android SDK + JDK 8+ no ambiente de build. |

---

## 2. O Que Já Existe e Foi Reaproveitado (Sem Duplicação)

1. **Autenticação, Contas e Backup Permanente**: `/api/auth.js`, `/api/accounts.js`, `lib/accountsCore.js`, `modules/firebaseSync.js` (Firestore + IndexedDB + proteção contra reset de perfil/foto/regras em atualizações).
2. **Chat Multiagente & Cofre de IAs**: `/api/chat.js`, `lib/orionCore.js`, `lib/aiVaultCore.js`, `lib/openRouterFreePool.js` (catálogo gratuito, streaming SSE, `<nexus_plan>` e limites de cota). Evoluído com `Tool Registry`, `Reasoning Engine`, `Persistent Tasks`, `NexusChatEvent` e `Model Router` com bloqueio de fallback pago silencioso.
3. **ARVION Dev & 3D Studio**: `api/arvion.js`, `lib/arvionCore.js`, `lib/blenderStudioCore.js`, `modules/blenderStudio.js`. Evoluído com o add-on Python `bpy` real, pairing token, pontos de restauração, loop de inspeção visual por captura de viewport e suíte real de testes.
4. **Globo 3D & Entrar no Globo**: `modules/earthGlobe.js` + `#globeImmersiveUi`. Evoluído diretamente em JS/CSS para o HUD OrbitTrack Mission Control.
5. **Android APK & System Manager**: `/android/src/com/nexus/axiom/` + `modules/systemManager.js`. Evoluídos com ponte térmica/bateria/refresh-rate/DND honesta e o **NEXUS Game Hub**.

---

## 3. Avaliação Honesta do Modelo (`Gemini 4 Hydrogen`) e IAs Conectadas

### O que a IA PODE fazer com segurança e veracidade
- Estruturar raciocínio adaptativo: responder conversas casuais com naturalidade (sem forçar jargões de Roblox ou blocos robóticos) e quebrar tarefas complexas em planos de 3–7 etapas específicas.
- Invocar ferramentas registradas e validadas no backend (`Tool Registry`), respeitando RBAC e exigindo aprovação humana explícita para ações destrutivas ou externas.
- Analisar imagens/capturas enviadas pelo usuário (inclusive screenshots da viewport do Blender) e gerar planos/código revisáveis.
- Operar com streaming real de tokens sem expor `thought` ou `thought_signature` internos na conversa.

### O que a IA NÃO PODE fazer (Limites Honestos)
- **Não executa comandos locais no PC ou no Blender sem a ponte conectada**: se o Blender desktop não estiver aberto com o add-on pareado, o status exibido é `OFFLINE` (com exportação `.glb` / `.py` como alternativa).
- **Não desbloqueia FPS nem altera renderização de jogos externos de terceiros** (ex.: afirmar "270 FPS em jogo externo" é tecnicamente falso em WebView/navegador). O Game Hub controla apenas FPS/escala/qualidade **do próprio NEXUS** e lê métricas reais expostas pelo navegador/Android.
- **Não altera pesos neurais próprios**: o Evolution Engine evolui prompts, memórias verificáveis, skills reutilizáveis e parâmetros testáveis com feedback humano — sem simular treinamento de pesos.
- **Não muda silenciosamente para modelos pagos**: qualquer fallback que implique custo exige aviso explícito e aprovação do usuário (orçamento padrão `R$ 0`).

---

## 4. Plano de Implantação Gratuita (`R$ 0` Budget)

- **NEXUS CORE**: `nexus-core/` preparado para **Oracle Cloud Infrastructure Always Free (Ampere A1 ARM64 — Ubuntu Server 22.04/24.04)** via `docker compose up -d`, sem contratar serviços pagos.
- **Banco de Dados**: PostgreSQL 16 em container ARM64 local/VM + camada atual em JSON/Firestore funcionando imediatamente enquanto o PostgreSQL não é ligado.
- **Modelos de IA**: Prioridade estrita para provedores gratuitos do Cofre de IAs (`OpenRouter :free`, `Groq`, `Gemini` dentro da cota gratuita configurada em ambiente).
