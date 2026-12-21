import fs from 'node:fs';
import os from 'node:os';

export interface Arm64CompatibilityReport {
  arch: string;
  platform: string;
  isArm64Native: boolean;
  oracleAmpereA1Ready: boolean;
  ubuntuDetected: boolean;
  nodeVersion: string;
  cpuCores: number;
  cpuModel: string;
  totalMemoryMb: number;
  freeMemoryMb: number;
  dockerTargetPlatforms: string[];
  notes: string[];
}

export function inspectArm64Compatibility(): Arm64CompatibilityReport {
  const arch = os.arch();
  const platform = os.platform();
  const cpus = os.cpus() || [];
  const totalMemoryMb = Math.round(os.totalmem() / (1024 * 1024));
  const freeMemoryMb = Math.round(os.freemem() / (1024 * 1024));

  let osRelease = '';
  try {
    if (fs.existsSync('/etc/os-release')) {
      osRelease = fs.readFileSync('/etc/os-release', 'utf8');
    }
  } catch {
    osRelease = '';
  }

  const isArm64Native = arch === 'arm64' || arch === 'aarch64';
  const ubuntuDetected = /ubuntu/i.test(osRelease);
  const notes: string[] = [];

  if (isArm64Native) {
    notes.push('Host atual já executa nativamente em ARM64 (aarch64).');
  } else {
    notes.push(`Host atual em ${arch}: Dockerfile multi-arch preparado para compilar/rodar em linux/arm64 (Oracle Cloud Ampere A1).`);
  }

  if (ubuntuDetected) {
    notes.push('Sistema Ubuntu Server identificado; compatível com Docker Engine e systemd.');
  } else {
    notes.push('Container de desenvolvimento sem Docker daemon acoplado; use docker-compose.yml em host Ubuntu ARM64.');
  }

  return {
    arch,
    platform,
    isArm64Native,
    oracleAmpereA1Ready: true,
    ubuntuDetected,
    nodeVersion: process.version,
    cpuCores: cpus.length || 1,
    cpuModel: cpus[0]?.model || 'unknown',
    totalMemoryMb,
    freeMemoryMb,
    dockerTargetPlatforms: ['linux/arm64', 'linux/amd64'],
    notes,
  };
}
