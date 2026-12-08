import { spawnSync } from 'node:child_process';
import { resolveFfmpeg } from '../lib/runtime.js';
import type { FlickerEvent } from '../schemas/audit.schema.js';

export interface FlickerScanOptions {
  sampleFps?: number;
  width?: number;
  height?: number;
  gridCols?: number;
  gridRows?: number;
  maxAllowedFrames?: number;
}

export interface FlickerScanResult {
  status: 'pass' | 'fail';
  sampledFps: number;
  frameCount: number;
  events: FlickerEvent[];
}

function decodeGrayFrames(videoPath: string, fps: number, width: number, height: number): Buffer[] {
  const ffmpeg = resolveFfmpeg();
  if (!ffmpeg.available || !ffmpeg.path) {
    throw new Error('FFmpeg binary not available for flicker scan.');
  }
  const vf = `fps=${fps},scale=${width}:${height}:flags=area,format=gray`;
  const res = spawnSync(
    ffmpeg.path,
    ['-hide_banner', '-nostats', '-v', 'error', '-i', videoPath, '-map', '0:v:0', '-an', '-vf', vf, '-f', 'rawvideo', 'pipe:1'],
    { maxBuffer: 128 * 1024 * 1024, windowsHide: true },
  );
  if (res.error || res.status !== 0) {
    throw new Error(`FFmpeg flicker decode failed: ${res.stderr?.toString('utf8') || res.error?.message}`);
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

export function scanFlicker(videoPath: string, opts: FlickerScanOptions = {}): FlickerScanResult {
  const sampleFps = opts.sampleFps ?? 30;
  const width = opts.width ?? 160;
  const height = opts.height ?? 90;
  const cols = opts.gridCols ?? 8;
  const rows = opts.gridRows ?? 6;
  const maxAllowedFrames = opts.maxAllowedFrames ?? 2;

  const frames = decodeGrayFrames(videoPath, sampleFps, width, height);
  const bw = Math.floor(width / cols);
  const bh = Math.floor(height / rows);

  interface Hit {
    frame: number;
    timeSec: number;
    peakBlockDiff: number;
    globalReturnDiff: number;
    region: string;
  }

  const hits: Hit[] = [];
  for (let i = 1; i < frames.length - 1; i++) {
    const prev = frames[i - 1];
    const curr = frames[i];
    const next = frames[i + 1];

    let gRet = 0;
    let gA = 0;
    let gB = 0;
    const len = width * height;
    for (let p = 0; p < len; p++) {
      gRet += Math.abs(prev[p] - next[p]);
      gA += Math.abs(prev[p] - curr[p]);
      gB += Math.abs(curr[p] - next[p]);
    }
    gRet /= len;
    gA /= len;
    gB /= len;

    let bestDiff = 0;
    let bestReturn = gRet;
    let bestRegion = 'global';
    let triggered = gRet <= 4.0 && gA >= 12.0 && gB >= 12.0;
    if (triggered) bestDiff = Math.min(gA, gB);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x0 = c * bw;
        const y0 = r * bh;
        const ret = blockDiff(prev, next, width, x0, y0, bw, bh);
        const da = blockDiff(prev, curr, width, x0, y0, bw, bh);
        const db = blockDiff(curr, next, width, x0, y0, bw, bh);
        if (ret <= 4.5 && da >= 16.0 && db >= 16.0) {
          triggered = true;
          const score = Math.min(da, db);
          if (score > bestDiff) {
            bestDiff = score;
            bestReturn = ret;
            bestRegion = `block(${c},${r})`;
          }
        }
      }
    }

    if (triggered) {
      hits.push({
        frame: i,
        timeSec: Math.round((i / sampleFps) * 1000) / 1000,
        peakBlockDiff: Math.round(bestDiff * 100) / 100,
        globalReturnDiff: Math.round(bestReturn * 100) / 100,
        region: bestRegion,
      });
    }
  }

  const events: FlickerEvent[] = [];
  for (const hit of hits) {
    const prevEvent = events[events.length - 1];
    if (prevEvent && hit.timeSec - prevEvent.endSec <= 2 / sampleFps + 1e-6) {
      prevEvent.endSec = hit.timeSec;
      prevEvent.frameCount += 1;
      if (hit.peakBlockDiff > prevEvent.peakBlockDiff) {
        prevEvent.peakBlockDiff = hit.peakBlockDiff;
        prevEvent.region = hit.region;
      }
      prevEvent.globalReturnDiff = Math.min(prevEvent.globalReturnDiff, hit.globalReturnDiff);
    } else {
      events.push({
        startSec: hit.timeSec,
        endSec: hit.timeSec,
        frameCount: 1,
        peakBlockDiff: hit.peakBlockDiff,
        globalReturnDiff: hit.globalReturnDiff,
        region: hit.region,
      });
    }
  }

  const totalFlickerFrames = events.reduce((acc, ev) => acc + ev.frameCount, 0);
  const hasSustained = events.some((ev) => ev.frameCount >= 3) || totalFlickerFrames > maxAllowedFrames;

  return {
    status: hasSustained ? 'fail' : 'pass',
    sampledFps: sampleFps,
    frameCount: frames.length,
    events,
  };
}
