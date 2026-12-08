import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { resolveFfmpeg, resolveFfprobe } from '../lib/runtime.js';
import type { ColorMetadata, SeamReport } from '../schemas/audit.schema.js';

function parseRationalFps(raw?: string): number | null {
  if (!raw) return null;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    return den > 0 && Number.isFinite(num / den) ? Math.round((num / den) * 1000) / 1000 : null;
  }
  const v = Number(raw);
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function auditColorMetadata(videoPath: string): ColorMetadata {
  const ffprobe = resolveFfprobe();
  if (!ffprobe.available || !ffprobe.path) {
    throw new Error('FFprobe binary not available.');
  }
  const res = spawnSync(
    ffprobe.path,
    ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', videoPath],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, windowsHide: true },
  );
  if (res.error || res.status !== 0) {
    throw new Error(`FFprobe failed on ${videoPath}: ${res.stderr || res.error?.message}`);
  }
  const parsed = JSON.parse(res.stdout) as {
    streams?: Array<Record<string, unknown>>;
    format?: Record<string, unknown>;
  };
  const v = (parsed.streams ?? []).find((s) => s.codec_type === 'video');
  if (!v) {
    throw new Error(`No video stream found in ${videoPath}`);
  }
  const warnings: string[] = [];
  const colorRange = (v.color_range as string | undefined) ?? null;
  const colorSpace = (v.color_space as string | undefined) ?? null;
  const colorPrimaries = (v.color_primaries as string | undefined) ?? null;
  const colorTransfer = (v.color_transfer as string | undefined) ?? null;

  if (!colorSpace || !colorPrimaries || !colorTransfer) {
    warnings.push('Color metadata tags (space/primaries/transfer) partially unset; browser playback may shift SDR gamma.');
  }

  return {
    width: typeof v.width === 'number' ? v.width : null,
    height: typeof v.height === 'number' ? v.height : null,
    fps: parseRationalFps((v.r_frame_rate as string | undefined) || (v.avg_frame_rate as string | undefined)),
    durationSec: parsed.format?.duration ? Math.round(Number(parsed.format.duration) * 1000) / 1000 : null,
    codecName: (v.codec_name as string | undefined) ?? null,
    pixFmt: (v.pix_fmt as string | undefined) ?? null,
    colorRange,
    colorSpace,
    colorPrimaries,
    colorTransfer,
    warnings,
  };
}

function extractSingleGrayBuffer(ffmpegPath: string, videoPath: string, fromTail: boolean): Buffer {
  const args = fromTail
    ? [
        '-hide_banner',
        '-v',
        'error',
        '-sseof',
        '-0.35',
        '-i',
        videoPath,
        '-map',
        '0:v:0',
        '-an',
        '-vf',
        'scale=240:136:flags=area,format=gray',
        '-f',
        'rawvideo',
        'pipe:1',
      ]
    : [
        '-hide_banner',
        '-v',
        'error',
        '-i',
        videoPath,
        '-map',
        '0:v:0',
        '-an',
        '-frames:v',
        '1',
        '-vf',
        'scale=240:136:flags=area,format=gray',
        '-f',
        'rawvideo',
        'pipe:1',
      ];
  const res = spawnSync(ffmpegPath, args, { maxBuffer: 32 * 1024 * 1024, windowsHide: true });
  if (res.error || res.status !== 0 || res.stdout.length < 240 * 136) {
    throw new Error(`Failed extracting seam frame from ${videoPath}`);
  }
  const frameBytes = 240 * 136;
  return fromTail ? res.stdout.subarray(res.stdout.length - frameBytes) : res.stdout.subarray(0, frameBytes);
}

function saveFramePng(ffmpegPath: string, videoPath: string, outPng: string, fromTail: boolean): void {
  const args = fromTail
    ? ['-hide_banner', '-v', 'error', '-y', '-sseof', '-0.35', '-i', videoPath, '-update', '1', '-frames:v', '1', outPng]
    : ['-hide_banner', '-v', 'error', '-y', '-i', videoPath, '-frames:v', '1', outPng];
  if (fromTail) {
    // Decode tail frames to temp image or pick last via reverse? For short segments, -sseof -0.15 with -update 1 outputs last frame cleanly.
    const tailRes = spawnSync(
      ffmpegPath,
      ['-hide_banner', '-v', 'error', '-y', '-sseof', '-0.15', '-i', videoPath, '-update', '1', outPng],
      { windowsHide: true },
    );
    if (tailRes.status === 0 && fs.existsSync(outPng)) return;
  }
  spawnSync(ffmpegPath, args, { windowsHide: true });
}

function edgeKeptPercent(prev: Buffer, next: Buffer, width = 240, height = 136, edgeDelta = 16): number {
  const rows = Math.floor(height * 0.85);
  const edges = (buf: Buffer) => {
    const out = new Uint8Array(width * rows);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < width; x++) {
        const o = y * width + x;
        const v = buf[o];
        if ((x + 1 < width && Math.abs(buf[o + 1] - v) > edgeDelta) || (y + 1 < rows && Math.abs(buf[o + width] - v) > edgeDelta)) {
          out[o] = 1;
        }
      }
    }
    return out;
  };
  const a = edges(prev);
  const b = edges(next);
  let total = 0;
  let kept = 0;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < width; x++) {
      const o = y * width + x;
      if (!a[o]) continue;
      total++;
      if (b[o] || (x > 0 && b[o - 1]) || (x + 1 < width && b[o + 1]) || (y > 0 && b[o - width]) || (y + 1 < rows && b[o + width])) {
        kept++;
      }
    }
  }
  return total < width * rows * 0.002 ? 100 : Math.round((kept / total) * 1000) / 10;
}

export function auditSeam(
  prevVideo: string,
  nextVideo: string,
  opts: { outDir: string; generateClip?: boolean },
): SeamReport {
  const ffmpeg = resolveFfmpeg();
  if (!ffmpeg.available || !ffmpeg.path) throw new Error('FFmpeg binary not available.');
  fs.mkdirSync(opts.outDir, { recursive: true });

  const prevMeta = auditColorMetadata(prevVideo);
  const nextMeta = auditColorMetadata(nextVideo);
  const mismatches: string[] = [];
  for (const key of ['width', 'height', 'fps', 'pixFmt', 'colorRange', 'colorSpace', 'colorPrimaries', 'colorTransfer'] as const) {
    if (prevMeta[key] !== nextMeta[key]) {
      mismatches.push(`${key}: ${String(prevMeta[key])} vs ${String(nextMeta[key])}`);
    }
  }

  const prevBuf = extractSingleGrayBuffer(ffmpeg.path, prevVideo, true);
  const nextBuf = extractSingleGrayBuffer(ffmpeg.path, nextVideo, false);
  let diffSum = 0;
  for (let i = 0; i < prevBuf.length; i++) diffSum += Math.abs(prevBuf[i] - nextBuf[i]);
  const meanPixelDiff = Math.round((diffSum / prevBuf.length) * 100) / 100;
  const edgeKeptPct = edgeKeptPercent(prevBuf, nextBuf);

  const prevLastFramePng = path.join(opts.outDir, 'seam-prev-last.png');
  const nextFirstFramePng = path.join(opts.outDir, 'seam-next-first.png');
  saveFramePng(ffmpeg.path, prevVideo, prevLastFramePng, true);
  saveFramePng(ffmpeg.path, nextVideo, nextFirstFramePng, false);

  let seamClipPath: string | undefined;
  if (opts.generateClip !== false && prevMeta.durationSec && nextMeta.durationSec) {
    const tailStart = Math.max(0, prevMeta.durationSec - 2.0);
    const clipOut = path.join(opts.outDir, 'seam-check.mp4');
    const r = spawnSync(
      ffmpeg.path,
      [
        '-hide_banner',
        '-v',
        'error',
        '-y',
        '-ss',
        String(tailStart),
        '-i',
        prevVideo,
        '-t',
        '2.0',
        '-i',
        nextVideo,
        '-filter_complex',
        '[0:v][1:v]concat=n=2:v=1:a=0[v]',
        '-map',
        '[v]',
        '-c:v',
        'libx264',
        '-pix_fmt',
        'yuv420p',
        '-crf',
        '20',
        clipOut,
      ],
      { windowsHide: true },
    );
    if (r.status === 0 && fs.existsSync(clipOut)) {
      seamClipPath = clipOut;
    }
  }

  return {
    prevVideo: path.resolve(prevVideo),
    nextVideo: path.resolve(nextVideo),
    colorConsistent: mismatches.length === 0,
    colorMismatches: mismatches,
    meanPixelDiff,
    edgeKeptPct,
    prevLastFramePng,
    nextFirstFramePng,
    seamClipPath,
  };
}
