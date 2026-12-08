import { spawnSync } from 'node:child_process';
import { resolveFfmpeg } from '../lib/runtime.js';
import type { LocalPopEvent } from '../schemas/audit.schema.js';

export interface LocalPopScanOptions {
  sampleFps?: number;
  width?: number;
  height?: number;
  gridCols?: number;
  gridRows?: number;
  allowedCuts?: number[];
  readingWindows?: { t0: number; t1: number }[];
}

export interface LocalPopScanResult {
  status: 'pass' | 'warn';
  sampledFps: number;
  frameCount: number;
  events: LocalPopEvent[];
}

function decodeFrames(videoPath: string, fps: number, width: number, height: number): Buffer[] {
  const ffmpeg = resolveFfmpeg();
  if (!ffmpeg.available || !ffmpeg.path) {
    throw new Error('FFmpeg binary not available for local-pop scan.');
  }
  const vf = `fps=${fps},scale=${width}:${height}:flags=area,format=gray`;
  const res = spawnSync(
    ffmpeg.path,
    ['-hide_banner', '-nostats', '-v', 'error', '-i', videoPath, '-map', '0:v:0', '-an', '-vf', vf, '-f', 'rawvideo', 'pipe:1'],
    { maxBuffer: 128 * 1024 * 1024, windowsHide: true },
  );
  if (res.error || res.status !== 0) {
    throw new Error(`FFmpeg local-pop decode failed: ${res.stderr?.toString('utf8') || res.error?.message}`);
  }
  const frameSize = width * height;
  const frames: Buffer[] = [];
  for (let offset = 0; offset + frameSize <= res.stdout.length; offset += frameSize) {
    frames.push(res.stdout.subarray(offset, offset + frameSize));
  }
  return frames;
}

function blockDiff(a: Buffer, b: Buffer, width: number, x0: number, y0: number, bw: number, bh: number): number {
  let sum = 0;
  for (let y = y0; y < y0 + bh; y++) {
    const rowOff = y * width;
    for (let x = x0; x < x0 + bw; x++) {
      sum += Math.abs(a[rowOff + x] - b[rowOff + x]);
    }
  }
  return sum / (bw * bh);
}

export function scanLocalPop(videoPath: string, opts: LocalPopScanOptions = {}): LocalPopScanResult {
  const sampleFps = opts.sampleFps ?? 15;
  const width = opts.width ?? 240;
  const height = opts.height ?? 136;
  const cols = opts.gridCols ?? 8;
  const rows = opts.gridRows ?? 6;
  const allowedCuts = opts.allowedCuts ?? [];
  const readingWindows = opts.readingWindows ?? [];

  const frames = decodeFrames(videoPath, sampleFps, width, height);
  const activeHeight = Math.floor(height * 0.85);
  const bw = Math.floor(width / cols);
  const bh = Math.floor(activeHeight / rows);

  const events: LocalPopEvent[] = [];
  for (let i = 2; i < frames.length - 2; i++) {
    const t = i / sampleFps;
    if (allowedCuts.some((cut) => Math.abs(cut - t) <= 2 / sampleFps)) continue;
    if (readingWindows.some((rw) => Math.abs(rw.t0 - t) <= 2 / sampleFps || Math.abs(rw.t1 - t) <= 2 / sampleFps)) {
      continue;
    }

    let best: LocalPopEvent | null = null;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x0 = c * bw;
        const y0 = r * bh;
        const pre = blockDiff(frames[i - 2], frames[i - 1], width, x0, y0, bw, bh);
        const jump = blockDiff(frames[i - 1], frames[i], width, x0, y0, bw, bh);
        const post1 = blockDiff(frames[i], frames[i + 1], width, x0, y0, bw, bh);
        const post2 = blockDiff(frames[i], frames[i + 2], width, x0, y0, bw, bh);
        if (jump >= 18 && pre <= 4.0 && post1 <= 4.0 && post2 <= 4.0) {
          if (!best || jump > best.jumpScore) {
            best = {
              timeSec: Math.round(t * 1000) / 1000,
              frameIndex: i,
              blockCol: c,
              blockRow: r,
              jumpScore: Math.round(jump * 100) / 100,
              preDiff: Math.round(pre * 100) / 100,
              postDiff: Math.round(Math.max(post1, post2) * 100) / 100,
            };
          }
        }
      }
    }
    if (best) events.push(best);
  }

  return {
    status: events.length > 0 ? 'warn' : 'pass',
    sampledFps: sampleFps,
    frameCount: frames.length,
    events,
  };
}
