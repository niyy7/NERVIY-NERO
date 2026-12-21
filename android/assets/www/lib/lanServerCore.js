const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const PAIR_COOKIE_NAME = 'nexus_lan_paired';
const PAIR_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const ENV_PAIR_KEY = 'NEXUS_LAN_PAIR_CODE';

function stripIpv6Prefix(rawIp) {
  const s = String(rawIp || '').trim();
  if (s.toLowerCase().startsWith('::ffff:')) {
    return s.slice(7);
  }
  return s;
}

function isLoopbackIp(rawIp) {
  const ip = stripIpv6Prefix(rawIp).toLowerCase();
  return ip === '127.0.0.1' || ip === '::1' || ip === 'localhost';
}

function isPrivateLanIpv4(rawIp) {
  const ip = stripIpv6Prefix(rawIp);
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  const nums = parts.map((p) => (/^\d+$/.test(p) ? Number(p) : -1));
  if (nums.some((n) => n < 0 || n > 255)) return false;
  const [a, b] = nums;
  if (a === 10) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  return false;
}

function isPrivateLanHostname(hostname) {
  const clean = String(hostname || '').trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!clean) return false;
  if (clean === 'localhost' || clean === '127.0.0.1' || clean === '::1') return true;
  return isPrivateLanIpv4(clean);
}

function extractDirectPeerIp(req) {
  const addr = req?.socket?.remoteAddress || req?.connection?.remoteAddress || '';
  return stripIpv6Prefix(addr);
}

function isVirtualInterfaceName(name) {
  const lower = String(name || '').toLowerCase();
  return /^(docker|veth|br-|virbr|tun|tap|wg|utun|vmnet|vboxnet|lo)/i.test(lower);
}

function isPreferredWifiName(name) {
  const lower = String(name || '').toLowerCase();
  return /^(wlan|wi-?fi|wlp|en0|eth|enp)/i.test(lower);
}

function discoverLanUrls(interfacesMap = os.networkInterfaces(), port = 3000, protocol = 'http') {
  const safePort = Number(port) || 3000;
  const proto = protocol === 'https' ? 'https' : 'http';
  const results = [];
  const seenIps = new Set();

  for (const [ifaceName, addrs] of Object.entries(interfacesMap || {})) {
    if (!Array.isArray(addrs)) continue;
    for (const entry of addrs) {
      if (!entry || entry.internal) continue;
      const family = String(entry.family || '').toLowerCase();
      if (family !== 'ipv4' && entry.family !== 4) continue;
      const ip = stripIpv6Prefix(entry.address);
      if (!isPrivateLanIpv4(ip) || seenIps.has(ip)) continue;
      seenIps.add(ip);
      const virtual = isVirtualInterfaceName(ifaceName);
      const preferred = !virtual && isPreferredWifiName(ifaceName);
      const portSuffix = ((proto === 'http' && safePort === 80) || (proto === 'https' && safePort === 443))
        ? ''
        : `:${safePort}`;
      results.push({
        interfaceName: ifaceName,
        ip,
        url: `${proto}://${ip}${portSuffix}`,
        isPreferredWifi: preferred,
        isVirtual: virtual,
      });
    }
  }

  results.sort((a, b) => {
    if (a.isVirtual !== b.isVirtual) return a.isVirtual ? 1 : -1;
    if (a.isPreferredWifi !== b.isPreferredWifi) return a.isPreferredWifi ? -1 : 1;
    return a.ip.localeCompare(b.ip);
  });

  return results;
}

function generatePairingCode() {
  return String(crypto.randomInt(100000, 1000000));
}

function normalizePairingCode(raw) {
  return String(raw || '').trim().replace(/[\s-]+/g, '').toUpperCase();
}

function verifyPairingCode(expected, candidate) {
  const left = normalizePairingCode(expected);
  const right = normalizePairingCode(candidate);
  if (!left || !right || left.length < 4) return false;
  const bufA = Buffer.from(left, 'utf8');
  const bufB = Buffer.from(right, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getLanConfigFilePath(dataDir) {
  return path.join(dataDir, 'nexus-lan-config.json');
}

function readLanConfig(dataDir, { isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) } = {}) {
  const envCode = normalizePairingCode(process.env[ENV_PAIR_KEY]);
  if (isServerless) {
    return {
      wifiEnabled: false,
      requirePairing: true,
      pairingCode: envCode || '',
      codeSource: envCode ? 'env' : 'none',
      updatedAt: 0,
      serverless: true,
    };
  }

  const filePath = getLanConfigFilePath(dataDir);
  let stored = null;
  try {
    if (fs.existsSync(filePath)) {
      stored = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch {
    stored = null;
  }

  const fallbackCode = stored?.pairingCode && normalizePairingCode(stored.pairingCode).length >= 4
    ? normalizePairingCode(stored.pairingCode)
    : generatePairingCode();

  const cfg = {
    wifiEnabled: stored && typeof stored.wifiEnabled === 'boolean' ? stored.wifiEnabled : true,
    requirePairing: stored && typeof stored.requirePairing === 'boolean' ? stored.requirePairing : true,
    lanOnlyStrict: stored && typeof stored.lanOnlyStrict === 'boolean' ? stored.lanOnlyStrict : true,
    pairingCode: envCode || fallbackCode,
    codeSource: envCode ? 'env' : 'generated',
    updatedAt: Number(stored?.updatedAt || Date.now()),
    serverless: false,
  };

  if (!stored) {
    try {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, JSON.stringify({
        wifiEnabled: cfg.wifiEnabled,
        requirePairing: cfg.requirePairing,
        lanOnlyStrict: cfg.lanOnlyStrict,
        pairingCode: fallbackCode,
        updatedAt: cfg.updatedAt,
      }, null, 2), 'utf8');
    } catch {
      // Non-fatal in read-only dirs
    }
  }

  return cfg;
}

function updateLanConfig(dataDir, patch = {}, { isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) } = {}) {
  if (isServerless) {
    throw new Error('Modo Wi-Fi Local não se aplica a funções serverless na nuvem. Use-o no servidor Node.js da sua rede local.');
  }
  const current = readLanConfig(dataDir, { isServerless: false });
  const next = {
    wifiEnabled: typeof patch.wifiEnabled === 'boolean' ? patch.wifiEnabled : current.wifiEnabled,
    requirePairing: typeof patch.requirePairing === 'boolean' ? patch.requirePairing : current.requirePairing,
    lanOnlyStrict: typeof patch.lanOnlyStrict === 'boolean' ? patch.lanOnlyStrict : current.lanOnlyStrict,
    pairingCode: patch.rotateCode ? generatePairingCode() : current.pairingCode,
    updatedAt: Date.now(),
  };
  const filePath = getLanConfigFilePath(dataDir);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(next, null, 2), 'utf8');
  return readLanConfig(dataDir, { isServerless: false });
}

function canManageLanHost({ user, peerIp, isCreator = false, isServerless = false } = {}) {
  if (isCreator) return true;
  if (isServerless || !user) return false;
  return isLoopbackIp(peerIp);
}

function checkLanAccessPolicy({ config, peerIp, isPaired = false, isCreator = false } = {}) {
  if (!config || config.serverless) {
    return { allowed: true, isLanClient: false, pairingRequired: false };
  }
  const cleanIp = stripIpv6Prefix(peerIp);
  if (!cleanIp || isLoopbackIp(cleanIp)) {
    return { allowed: true, isLanClient: false, pairingRequired: false };
  }
  const isPrivatePeer = isPrivateLanIpv4(cleanIp);
  if (!isPrivatePeer) {
    // Cloud reverse-proxy or non-private peer passes to normal auth/CORS checks
    return { allowed: true, isLanClient: false, pairingRequired: false };
  }
  if (!config.wifiEnabled) {
    return {
      allowed: false,
      statusCode: 403,
      isLanClient: true,
      pairingRequired: false,
      error: 'Acesso por Wi-Fi Local desativado pelo administrador neste servidor.',
    };
  }
  if (config.requirePairing && !isPaired && !isCreator) {
    return {
      allowed: false,
      statusCode: 403,
      isLanClient: true,
      pairingRequired: true,
      error: 'Dispositivo no Wi-Fi Local ainda não pareado. Informe o PIN Wi-Fi exibido no NEXUS do computador.',
    };
  }
  return {
    allowed: true,
    isLanClient: true,
    pairingRequired: false,
  };
}

module.exports = {
  PAIR_COOKIE_NAME,
  PAIR_TTL_MS,
  stripIpv6Prefix,
  isLoopbackIp,
  isPrivateLanIpv4,
  isPrivateLanHostname,
  extractDirectPeerIp,
  discoverLanUrls,
  generatePairingCode,
  normalizePairingCode,
  verifyPairingCode,
  readLanConfig,
  updateLanConfig,
  canManageLanHost,
  checkLanAccessPolicy,
};
