/**
 * NERVIY-NERO Release Packaging Script (ESM with archiver ZipArchive)
 * Bundles clean source code into 'nerviy-nero-latest.zip', excluding secrets,
 * local databases, APKs, keystores, and heavy recordings.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ZipArchive } from 'archiver';

const archiveName = 'nerviy-nero-latest.zip';
const outputPath = path.resolve(process.cwd(), archiveName);

console.log('Packaging clean NERVIY-NERO source release into ZIP...');

if (fs.existsSync(outputPath)) {
  fs.unlinkSync(outputPath);
}

const output = fs.createWriteStream(outputPath);
const archive = new ZipArchive({
  zlib: { level: 9 },
});

output.on('close', () => {
  console.log(`Created release archive: ${archiveName} (${archive.pointer()} bytes)`);
  console.log('Target private repository: https://github.com/niyy7/NERVIY-NERO (attach heavy binaries only via Releases if needed, never commit APKs or secrets).');
});

archive.on('warning', (err) => {
  if (err.code === 'ENOENT') {
    console.warn('Warning:', err);
  } else {
    throw err;
  }
});

archive.on('error', (err) => {
  throw err;
});

archive.pipe(output);

archive.glob('**/*', {
  cwd: process.cwd(),
  dot: false,
  ignore: [
    'node_modules/**',
    'vendor/**',
    '.git/**',
    '.aistudio/**',
    '.gmp_cache/**',
    '.data/**',
    '.playwright-cli/**',
    '.vercel/**',
    '.env',
    '.env.*',
    'android/bin/**',
    'android/gen/**',
    'android/keystore/**',
    'public/downloads/*.apk',
    'public/downloads/*.aab',
    'public/assets/aistudio/*.mp4',
    'public/assets/aistudio/*.pdf',
    'public/assets/aistudio/Screen_Recording_*',
    'public/assets/aistudio/Screenshot_*',
    'public/assets/aistudio/IMG-*',
    'public/assets/aistudio/file_*',
    '*.apk',
    '*.aab',
    '*.jks',
    '*.keystore',
    '*.zip',
    '*.tar.gz',
  ],
});

archive.finalize();
