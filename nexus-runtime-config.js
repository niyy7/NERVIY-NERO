// Optional build-time default server URL injected for standalone APK builds (empty on web).
window.__NEXUS_BUILD_SERVER_URL__ = window.__NEXUS_BUILD_SERVER_URL__ || '';

// Camada de animações: resposta ao toque nos botões e abertura suave de diálogos.
// :where() evita sobrepor estilos já definidos em styles.css.
(() => {
  if (typeof document === 'undefined') return;
  const style = document.createElement('style');
  style.textContent = `
:where(button,[role="button"]){transition:scale .16s cubic-bezier(.2,.8,.2,1),filter .16s}
:where(button,[role="button"]):active:not(:disabled){scale:.95;filter:brightness(1.15)}
:where(dialog)[open]{animation:nero-abrir .3s cubic-bezier(.2,.8,.2,1) backwards}
@keyframes nero-abrir{from{opacity:0;scale:.94;translate:0 12px}}
@media (prefers-reduced-motion:reduce){
:where(button,[role="button"]){transition:none}
:where(dialog)[open]{animation:none}
}`;
  document.head.appendChild(style);
})();
