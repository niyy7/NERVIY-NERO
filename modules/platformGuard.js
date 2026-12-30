(function () {
  'use strict';

  function detectPlatform() {
    const hasTauri = Boolean(window.__TAURI_INTERNALS__ || window.__TAURI__);
    if (hasTauri) return 'tauri';
    const hasAndroidBridge = Boolean(window.NexusAndroid);
    const isBundledAndroid = Boolean(window.NexusRuntime && window.NexusRuntime.isBundledApp && window.NexusRuntime.isBundledApp());
    if (hasAndroidBridge || isBundledAndroid) return 'android';
    return 'web';
  }

  const PLATFORM = detectPlatform();

  const CAPABILITIES = {
    android: {
      label: 'Android (App)',
      aiChat: true,
      cloudSync: true,
      nativeVoice: true,
      blenderLocalBridge: false,
      lanServer: true,
      homeShortcut: true,
      haptics: true,
      screenCapture: false,
      note: 'Versão Android ativa. A ponte local direta do Blender e leitura de arquivos de desktop exigem a versão PC (Tauri).',
    },
    tauri: {
      label: 'PC Desktop (Tauri)',
      aiChat: true,
      cloudSync: true,
      nativeVoice: true,
      blenderLocalBridge: true,
      lanServer: true,
      homeShortcut: false,
      haptics: false,
      screenCapture: true,
      note: 'Versão PC Desktop (Tauri) ativa com suporte completo a janela nativa, arquivos locais e ponte Blender.',
    },
    web: {
      label: 'Web (Navegador)',
      aiChat: true,
      cloudSync: true,
      nativeVoice: false,
      blenderLocalBridge: false,
      lanServer: false,
      homeShortcut: false,
      haptics: false,
      screenCapture: true,
      note: 'Você está na versão Web. Atalhos nativos, vibração, ponte local Blender e servidor LAN funcionam apenas no app Android ou PC (Tauri).',
    },
  };

  function getCapabilityState() {
    return {
      platform: PLATFORM,
      ...(CAPABILITIES[PLATFORM] || CAPABILITIES.web),
    };
  }

  function renderPlatformBanner() {
    const banner = document.getElementById('platformStatusBanner');
    if (!banner) return;
    const cap = getCapabilityState();
    document.body.dataset.platform = cap.platform;
    if (cap.platform === 'web') {
      banner.hidden = false;
      banner.innerHTML = '';
      const strong = document.createElement('strong');
      strong.textContent = 'Versão Web ativa';
      const sep = document.createTextNode(' · ');
      const span = document.createElement('span');
      span.textContent = 'Recursos nativos de dispositivo (atalhos, servidor LAN e ponte local Blender) exigem o app Android ou PC (Tauri). ';
      const link = document.createElement('a');
      link.href = 'https://github.com/niyy7/NERVIY-NERO/releases/latest';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = 'Baixar APK (Releases)';
      link.className = 'platform-banner-link';
      banner.append(strong, sep, span, link);
    } else if (cap.platform === 'android') {
      banner.hidden = true;
    } else {
      banner.hidden = true;
    }
  }

  function guardNavigationNotice(viewId) {
    const cap = getCapabilityState();
    const toast = (msg) => {
      if (typeof window.showToast === 'function') window.showToast(msg);
    };
    if (viewId === 'mine-pc' && cap.platform !== 'tauri') {
      toast('Mine PC é apenas visualização no navegador/celular. Ponte local real disponível no PC (Tauri).');
    } else if (viewId === 'blender-studio' && !cap.blenderLocalBridge) {
      toast('Blender Studio: visualização 3D ativa aqui; execução direta de scripts bpy exige a versão PC (Tauri).');
    } else if (viewId === 'screen' && cap.platform === 'android') {
      toast('No celular, use o envio manual de print para análise visual com segurança.');
    }
  }

  function syncBottomNavActive(viewId) {
    const nav = document.getElementById('nerviyBottomNav');
    if (!nav) return;
    const labViews = new Set([
      'blender-studio', 'solar', 'earth-live', 'maps', 'mine-pc',
      'olho', 'screen', 'music', 'flock', 'klyra', 'infinall',
      'leaderboard', 'missions', 'references', 'skills', 'integrations',
    ]);
    nav.querySelectorAll('.nbn-item').forEach((btn) => {
      const target = btn.getAttribute('data-bottom-nav');
      const active =
        target === viewId ||
        (target === 'lab' && labViews.has(viewId));
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-current', active ? 'page' : 'false');
    });
  }

  function closeLabDrawer() {
    const sidebar = document.getElementById('sidebar');
    const scrim = document.getElementById('scrim');
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    if (sidebar) sidebar.classList.remove('open');
    if (scrim) scrim.classList.remove('open');
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
  }

  function openLabDrawer() {
    const sidebar = document.getElementById('sidebar');
    const scrim = document.getElementById('scrim');
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    if (sidebar && sidebar.classList.contains('open')) {
      closeLabDrawer();
      return;
    }
    if (sidebar) sidebar.classList.add('open');
    if (scrim) scrim.classList.add('open');
    if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'true');
    const firstLab = document.querySelector('[data-lab-item="1"]');
    if (firstLab && typeof firstLab.scrollIntoView === 'function') {
      firstLab.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  function wireClickOutsideClosers() {
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (!t || typeof t.matches !== 'function') return;

      // 1. Clicking backdrop/scrim directly closes sidebar / Lab drawer
      if (t.id === 'scrim' || t.id === 'moreDrawerBackdrop') {
        closeLabDrawer();
        if (t.id === 'moreDrawerBackdrop') t.hidden = true;
        return;
      }

      // 2. Clicking directly on modal backdrop empty area closes non-critical modals
      const isBackdropMatch = t.matches('.modal:not([hidden]):not(#otaUpdateModal), .modal-backdrop:not([hidden]), .crop-modal-overlay, .flock-modal-overlay, .flock-modal-backdrop, .klyra-modal-backdrop');
      if (isBackdropMatch && t.getAttribute('data-lock-close') !== '1') {
        const closeBtn = t.querySelector('#closeInstallModalBtn, #closeBetaAdminModal, #closeCreatorPhotoModal, #closeCommandMatrix, #closeValkyrieLightbox, [id^="close"], .crop-cancel-btn, .flock-modal-close, .klyra-modal-close');
        if (closeBtn) closeBtn.click();
        else if (t.id) t.hidden = true;
        else t.remove();
        return;
      }

      // 3. Clicking empty area outside open floating panels closes them
      const quotaPanel = document.getElementById('creatorQuotaSideMonitor');
      if (quotaPanel && !quotaPanel.hidden && !quotaPanel.contains(t) && !t.closest('#creatorQuotaAlertBtn')) {
        quotaPanel.hidden = true;
      }
      const accMenu = document.getElementById('topbarAccountMenu');
      if (accMenu && !accMenu.hidden && !accMenu.contains(t) && !t.closest('#topbarAccountBtn, #accountProfileBtn')) {
        accMenu.hidden = true;
      }
      const powerPop = document.getElementById('aiPowerPopover');
      if (powerPop && !powerPop.hidden && !powerPop.contains(t) && !t.closest('#aiPowerBtn, #aiPowerMode')) {
        powerPop.hidden = true;
      }
    });
  }

  function wireBottomNav() {
    const nav = document.getElementById('nerviyBottomNav');
    if (!nav) return;
    nav.querySelectorAll('[data-bottom-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-bottom-nav');
        if (target === 'lab') {
          openLabDrawer();
          return;
        }
        closeLabDrawer();
        if (typeof window.NexusNavigate === 'function') {
          window.NexusNavigate(target);
        } else {
          const sideBtn = document.querySelector(`.main-nav [data-nav="${target}"]`);
          if (sideBtn) sideBtn.click();
        }
        guardNavigationNotice(target);
        syncBottomNavActive(target);
      });
    });

    document.addEventListener('click', (e) => {
      const navBtn = e.target.closest?.('[data-nav]');
      if (!navBtn) return;
      const target = navBtn.getAttribute('data-nav');
      if (target) {
        guardNavigationNotice(target);
        syncBottomNavActive(target);
      }
    });
  }

  function decorateUnsupportedButtons() {
    const cap = getCapabilityState();
    if (cap.platform === 'web') {
      const pinIds = ['cfgPinHomeShortcutBtn', 'cpPinHomeShortcutBtn'];
      pinIds.forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.title = 'Fixar atalho nativo na tela inicial funciona no app Android (One UI). Na Web use "Adicionar à tela inicial" do navegador.';
      });
    }
  }

  function init() {
    renderPlatformBanner();
    wireBottomNav();
    wireClickOutsideClosers();
    decorateUnsupportedButtons();
    syncBottomNavActive('central');
  }

  window.NerviyPlatform = {
    detectPlatform,
    getCapabilityState,
    guardNavigationNotice,
    syncBottomNavActive,
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
