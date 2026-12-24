#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const WWW_DIR = path.join(ROOT, 'android', 'assets', 'www');

function resetDir(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
}

function copyFile(relSrc, relDest = relSrc) {
  const src = path.join(ROOT, relSrc);
  const dest = path.join(WWW_DIR, relDest);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing source asset for Android bundle: ${relSrc}`);
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
}

function copyDir(relSrc, relDest = relSrc, filterFn = () => true) {
  const srcDir = path.join(ROOT, relSrc);
  const destDir = path.join(WWW_DIR, relDest);
  if (!fs.existsSync(srcDir)) return;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const srcPath = path.join(srcDir, entry.name);
    const relPath = path.join(relSrc, entry.name);
    if (!filterFn(entry.name, relPath, entry)) continue;
    if (entry.isDirectory()) {
      copyDir(relPath, path.join(relDest, entry.name), filterFn);
    } else if (entry.isFile()) {
      fs.mkdirSync(destDir, { recursive: true });
      fs.copyFileSync(srcPath, path.join(destDir, entry.name));
    }
  }
}

function main() {
  resetDir(WWW_DIR);

  // Core HTML/CSS/JS/Manifest
  ['index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'nexus-runtime-config.js'].forEach((f) => copyFile(f));
  if (fs.existsSync(path.join(ROOT, 'public', 'download.html'))) {
    copyFile('public/download.html', 'download.html');
  }

  // Inject optional build-time public cloud backend URL into www/nexus-runtime-config.js (never preview URLs or private LAN IPs)
  const rawBuildUrl = String(process.env.NEXUS_PUBLIC_SERVER_URL || process.env.APP_URL || '').trim().replace(/\/+$/, '');
  const isPrivateLanBuildUrl = /^https?:\/\/(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(rawBuildUrl);
  const isInvalidBuildUrl = !/^https?:\/\//i.test(rawBuildUrl)
    || isPrivateLanBuildUrl
    || /ais-(?:dev|pre)-|\.run\.app|nexus-axiom\.app|nexus-axiom\.local|appassets\.androidplatform\.net/i.test(rawBuildUrl);
  const safeBuildUrl = isInvalidBuildUrl ? '' : rawBuildUrl;
  // Prefix the URL and keep the rest of the file (UI code lives there too).
  const runtimeConfig = fs.readFileSync(path.join(ROOT, 'nexus-runtime-config.js'), 'utf8');
  fs.writeFileSync(
    path.join(WWW_DIR, 'nexus-runtime-config.js'),
    `window.__NEXUS_BUILD_SERVER_URL__ = ${JSON.stringify(safeBuildUrl)};\n${runtimeConfig}`,
    'utf8'
  );

  // Runtime libs (skip *.test.js) and frontend modules
  copyDir('lib', 'lib', (name) => !name.endsWith('.test.js') && name.endsWith('.js'));
  copyDir('modules', 'modules', (name) => name.endsWith('.js'));

  // Brand icons, cloned voice reference assets, KlyraTalk portraits, and Valkyrie runtime artwork (keep bundle lean by skipping debug media)
  copyDir('assets', 'assets');
  copyDir('public/assets/voice', 'public/assets/voice');
  copyDir('public/assets/klyra', 'public/assets/klyra');
  const runtimeValkyrie = 'public/assets/aistudio/1796043974954_220913b8.jpg';
  if (fs.existsSync(path.join(ROOT, runtimeValkyrie))) {
    copyFile(runtimeValkyrie, runtimeValkyrie);
  }

  // Vendor 3D + geographic data for completely offline-ready 3D globe & studios
  copyFile('node_modules/three/build/three.module.js', 'vendor/three/three.module.js');
  if (fs.existsSync(path.join(ROOT, 'node_modules/three/build/three.core.js'))) {
    copyFile('node_modules/three/build/three.core.js', 'vendor/three/three.core.js');
  }
  copyFile('node_modules/topojson-client/dist/topojson-client.min.js', 'vendor/topojson-client/topojson-client.min.js');
  copyFile('node_modules/world-atlas/land-50m.json', 'vendor/world-atlas/land-50m.json');
  copyFile('node_modules/world-atlas/countries-110m.json', 'vendor/world-atlas/countries-110m.json');

  // Compute deterministic web build hash so APK freshness checks detect outdated APKs
  const buildHash = crypto.createHash('sha256');
  for (const rel of ['index.html', 'styles.css', 'app.js', 'manifest.webmanifest']) {
    const full = path.join(ROOT, rel);
    if (fs.existsSync(full)) {
      buildHash.update(rel);
      buildHash.update(fs.readFileSync(full));
    }
  }
  const modsDir = path.join(ROOT, 'modules');
  if (fs.existsSync(modsDir)) {
    for (const f of fs.readdirSync(modsDir).filter((n) => n.endsWith('.js')).sort()) {
      buildHash.update(`modules/${f}`);
      buildHash.update(fs.readFileSync(path.join(modsDir, f)));
    }
  }
  const webBuildHash = buildHash.digest('hex').slice(0, 12);

  // Record bundle metadata marker
  fs.writeFileSync(
    path.join(WWW_DIR, '.nexus-bundle.json'),
    JSON.stringify({
      appName: 'NERVIY-NERO',
      bundledAt: new Date().toISOString(),
      webBuildHash,
      mode: 'standalone-local-www',
      configuredServerUrl: safeBuildUrl || null,
    }, null, 2)
  );

  console.log(`Bundled standalone Android web assets (hash ${webBuildHash}) into ${WWW_DIR}`);
}

main();
