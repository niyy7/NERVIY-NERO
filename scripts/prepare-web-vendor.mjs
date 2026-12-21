#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const COPIES = [
  ['node_modules/three/build/three.module.js', 'vendor/three/three.module.js'],
  ['node_modules/three/build/three.core.js', 'vendor/three/three.core.js'],
  ['node_modules/topojson-client/dist/topojson-client.min.js', 'vendor/topojson-client/topojson-client.min.js'],
  ['node_modules/world-atlas/land-50m.json', 'vendor/world-atlas/land-50m.json'],
  ['node_modules/world-atlas/countries-110m.json', 'vendor/world-atlas/countries-110m.json'],
];

function main() {
  let copied = 0;
  for (const [srcRel, destRel] of COPIES) {
    const src = path.join(ROOT, srcRel);
    const dest = path.join(ROOT, destRel);
    if (!fs.existsSync(src)) {
      if (srcRel.endsWith('three.core.js')) continue;
      throw new Error(`Missing required vendor asset: ${srcRel}`);
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    copied++;
  }
  console.log(`Prepared ${copied} web vendor assets in /vendor`);
}

main();
