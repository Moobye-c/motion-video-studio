import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);

export interface BinaryProbe {
  available: boolean;
  path: string | null;
  source: 'bundled' | 'env' | 'system' | 'missing';
  version: string | null;
}

export interface DoctorReport {
  ok: boolean;
  platform: NodeJS.Platform;
  projectRoot: string;
  node: { available: boolean; version: string };
  ffmpeg: BinaryProbe;
  ffprobe: BinaryProbe;
  browser: BinaryProbe;
  packages: Record<string, { installed: boolean; version: string | null }>;
}

function probeCommandVersion(bin: string, args: string[]): string | null {
  try {
    const res = spawnSync(bin, args, {
      encoding: 'utf8',
      timeout: 8000,
      windowsHide: true,
      maxBuffer: 256 * 1024,
    });
    if (res.error || res.status !== 0) return null;
    const text = (res.stdout || res.stderr || '').trim();
    return text.split(/\r?\n/)[0] || 'available';
  } catch {
    return null;
  }
}

function resolveCommandOnPath(name: string): string | null {
  const cmd = process.platform === 'win32' ? 'where' : 'which';
  const res = spawnSync(cmd, [name], { encoding: 'utf8', windowsHide: true, timeout: 5000 });
  if (res.error || res.status !== 0) return null;
  const first = (res.stdout || '').split(/\r?\n/).map((s) => s.trim()).find(Boolean);
  return first && fs.existsSync(first) ? first : null;
}

export function resolveFfmpeg(): BinaryProbe {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    const p = process.env.FFMPEG_PATH;
    return { available: true, path: p, source: 'env', version: probeCommandVersion(p, ['-version']) };
  }
  try {
    const bundled = require('ffmpeg-static') as string | null;
    if (bundled && fs.existsSync(bundled)) {
      return {
        available: true,
        path: bundled,
        source: 'bundled',
        version: probeCommandVersion(bundled, ['-version']),
      };
    }
  } catch {
    // Fallback to PATH
  }
  const sys = resolveCommandOnPath('ffmpeg');
  if (sys) {
    return { available: true, path: sys, source: 'system', version: probeCommandVersion(sys, ['-version']) };
  }
  return { available: false, path: null, source: 'missing', version: null };
}

export function resolveFfprobe(): BinaryProbe {
  if (process.env.FFPROBE_PATH && fs.existsSync(process.env.FFPROBE_PATH)) {
    const p = process.env.FFPROBE_PATH;
    return { available: true, path: p, source: 'env', version: probeCommandVersion(p, ['-version']) };
  }
  try {
    const mod = require('ffprobe-static') as { path?: string };
    if (mod?.path && fs.existsSync(mod.path)) {
      return {
        available: true,
        path: mod.path,
        source: 'bundled',
        version: probeCommandVersion(mod.path, ['-version']),
      };
    }
  } catch {
    // Fallback to PATH
  }
  const sys = resolveCommandOnPath('ffprobe');
  if (sys) {
    return { available: true, path: sys, source: 'system', version: probeCommandVersion(sys, ['-version']) };
  }
  return { available: false, path: null, source: 'missing', version: null };
}

export function resolveBrowser(): BinaryProbe {
  const envPath = process.env.REMOTION_BROWSER_EXECUTABLE || process.env.CHROME_PATH;
  if (envPath && fs.existsSync(envPath)) {
    return { available: true, path: envPath, source: 'env', version: 'configured' };
  }

  const candidates =
    process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
          'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : process.platform === 'darwin'
        ? [
            '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
            '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
            '/Applications/Chromium.app/Contents/MacOS/Chromium',
          ]
        : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'];

  for (const candidate of candidates) {
    if (candidate && fs.existsSync(candidate)) {
      return { available: true, path: candidate, source: 'system', version: path.basename(candidate) };
    }
  }

  return { available: false, path: null, source: 'missing', version: null };
}

function probePackage(pkgName: string): { installed: boolean; version: string | null } {
  try {
    const pkgPath = require.resolve(`${pkgName}/package.json`);
    const raw = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { version?: string };
    return { installed: true, version: raw.version ?? null };
  } catch {
    try {
      const entryPath = require.resolve(pkgName);
      let dir = path.dirname(entryPath);
      for (let i = 0; i < 4; i++) {
        const candidate = path.join(dir, 'package.json');
        if (fs.existsSync(candidate)) {
          const raw = JSON.parse(fs.readFileSync(candidate, 'utf8')) as { name?: string; version?: string };
          if (raw.name === pkgName) return { installed: true, version: raw.version ?? null };
        }
        dir = path.dirname(dir);
      }
    } catch {
      // ignore
    }
    return { installed: false, version: null };
  }
}

export function runDoctor(projectRoot = process.cwd()): DoctorReport {
  const ffmpeg = resolveFfmpeg();
  const ffprobe = resolveFfprobe();
  const browser = resolveBrowser();
  const packageNames = [
    'remotion',
    '@remotion/bundler',
    '@remotion/renderer',
    '@remotion/three',
    'three',
    '@react-three/fiber',
    'zod',
  ];
  const packages: Record<string, { installed: boolean; version: string | null }> = {};
  for (const name of packageNames) {
    packages[name] = probePackage(name);
  }

  const ok =
    ffmpeg.available &&
    ffprobe.available &&
    browser.available &&
    packages['remotion']?.installed === true &&
    packages['@remotion/renderer']?.installed === true &&
    packages['@remotion/three']?.installed === true;

  return {
    ok,
    platform: process.platform,
    projectRoot: path.resolve(projectRoot),
    node: { available: true, version: process.version },
    ffmpeg,
    ffprobe,
    browser,
    packages,
  };
}
