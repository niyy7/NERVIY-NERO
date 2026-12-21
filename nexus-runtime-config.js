// Optional build-time default server URL injected for standalone APK builds (empty on web).
window.__NEXUS_BUILD_SERVER_URL__ = window.__NEXUS_BUILD_SERVER_URL__ || '';

// Cabine em 1ª pessoa do modo "Entrar no Globo"
document.addEventListener('DOMContentLoaded', () => {
  const s = document.createElement('script');
  s.src = '/modules/globeCockpit.js';
  document.body.appendChild(s);
}, { once: true });
