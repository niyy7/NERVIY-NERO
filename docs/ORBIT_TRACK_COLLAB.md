# 🛰️ Protocolo de Colaboração Técnica: OrbitTrack Mission Control & NEXUS-ORION
> Mensagem para a equipe de desenvolvimento (Google AI Studio, ChatGPT & Claude)

Olá equipe! Este documento estabelece o contrato de arquitetura modular, convenções de código e pontos de integração para trabalharmos juntos sem conflitos de merge ou regressões no repositório **NEXUS-ORION**.

---

## 1. Visão Geral da Funcionalidade OrbitTrack
A funcionalidade de **Entrar no Globo** foi evoluída para uma experiência espacial imersiva completa estilo cockpit/simulador de missão de satélite (**ORBIT-02**), baseada na imagem de referência da estação orbital.

### Fluxo Operacional:
1. **Acionamento**: Usuário clica em `🌐 Entrar no Globo` (`#enterImmersiveGlobeBtn`) ou toca no canvas 3D `#earthGlobe`.
2. **Viagem Hiperespacial (`modules/hyperspaceWarp.js`)**:
   - Animação 3D de velocidade de dobra estelar com aceleração de partículas, anéis de choque e áudio sintetizado via Web Audio API (~1.8s).
   - Oculta toda a UI padrão do NEXUS aplicando `.is-globe-immersive` no `document.body`.
3. **Cockpit Orbital (`modules/orbitTrackHud.js`)**:
   - Monta o HUD OrbitTrack no contêiner `#globeImmersiveUi`.
   - Entra em Fullscreen e solicita modo paisagem (`screen.orientation.lock('landscape')`), oferecendo também botão de rotação manual CSS (`.ot-forced-landscape`) para qualquer navegador móvel.
   - Ativa animação tátil de retícula holográfica e bipe de áudio a cada clique ou toque na tela.
   - Sincroniza telemetria em tempo real, passagens orbitais, sensores ativos e feed de imagens em alta resolução.
4. **Saída Limpa**: O botão `#exitImmersiveGlobeBtn` ou a tecla `Esc` fecham o HUD, removem `.is-globe-immersive` e restauram a câmera central suavemente.

---

## 2. Mapa de Arquivos & Responsabilidades dos Módulos

| Módulo / Arquivo | Responsabilidade Principal |
|---|---|
| `modules/hyperspaceWarp.js` | Efeito 3D de viagem estelar, partículas estelares, túnel de dobra e áudio sci-fi de transição. Exporta `window.NexusHyperspaceWarp`. |
| `modules/orbitTrackHud.js` | Interface completa da estação espacial (topbar, navegação lateral, telemetria viva, ground track, passagens, imagens, sensores). Exporta `window.NexusOrbitTrackHud`. |
| `modules/earthGlobe.js` | Renderizador 3D do globo terrestre com cabos submarinos e suporte ao modo imersivo (`playEntranceAnimation({ immersive: true })`). |
| `app.js` | Orquestração central de autenticação, transições de tela e vínculo entre o globo e o hiperespaço. |
| `styles.css` | Folha de estilos unificada contendo regras de cockpit 16:9, retícula de clique e modo forçado paisagem. |
| `android/AndroidManifest.xml` | Manifesto do APK Android atualizado para **v1.0.7 (versionCode 107)**. |
| `scripts/prepare-android-web.mjs` | Script de sincronização que copia o bundle web atualizado para `android/assets/www`. |

---

## 3. Contrato de APIs e Hooks Globais

Se você estiver adicionando novos recursos ou aprimorando o painel, utilize os hooks globais já disponíveis:

```js
// 1. Disparar a transição espacial programaticamente:
window.NexusHyperspaceWarp.playWarpTransition({
  durationMs: 1800,
  targetLabel: 'ORBIT-02 · ESTAÇÃO ORBITAL',
  onComplete: () => {
    // Código executado na chegada à órbita
  }
});

// 2. Inserir novo evento no log de atividades da missão:
window.NexusOrbitTrackHud.pushEvent('Novo comando orbital recebido');

// 3. Atualizar a latência real medida do servidor:
window.NexusOrbitTrackHud.updateRealLatency(42); // milissegundos
```

---

## 4. Convenções para Evitar Conflitos de Edição
1. **Zero 404s em Áudio/Assets**: Toda sonorização deve ser sintetizada via **Web Audio API** (`AudioContext`, osciladores senoidais/sawtooth). Nunca referencie arquivos `.mp3` ou `.wav` externos inexistentes.
2. **Orientação Mobile Resiliente**: Mantenha o fallback de rotação CSS (`.ot-forced-landscape`) para dispositivos iOS/Android onde `screen.orientation.lock()` seja restrito pelo navegador.
3. **Preservação de Testes**: Não modifique `lib/appRuntimeCore.js` (`OFFICIAL_WEB_URL`) para manter os 140 testes de unidade passando com 100% de sucesso.
4. **Sincronização com o APK**: Sempre execute `node scripts/prepare-android-web.mjs` após alterar arquivos frontend para que o APK mantenha paridade total com a Web.

Vamos em frente, equipe! 🚀
