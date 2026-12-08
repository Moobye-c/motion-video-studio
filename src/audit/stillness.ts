import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { resolveFfmpeg } from '../lib/runtime.js';
import type { MotionGatesConfig } from '../schemas/design.schema.js';

export interface StillnessWindow {
  t0: number;
  t1: number;
}

export interface StillnessRunOptions {
  videoPath: string;
  outDir: string;
  readings?: StillnessWindow[];
  allowedCuts?: number[];
  benchmark?: string;
  gates?: Partial<MotionGatesConfig>;
  projectRoot?: string;
}

interface UpstreamStillnessModule {
  STILLNESS_DEFAULTS: Record<string, number>;
  measureStillness: (
    video: string,
    opts?: { ffmpeg?: string; gates?: Record<string, number> },
  ) => {
    fps: number;
    area: number[];
    comp: unknown;
    cuts: unknown[];
    duration: number;
    method: Record<string, unknown>;
  };
  scoreStillness: (input: Record<string, unknown>) => {
    status: string;
    judgment: string;
    reasons: string[];
    review: string[];
    measured: Record<string, unknown>;
  };
  stillnessSvg: (input: Record<string, unknown>) => string;
  stillnessPng: (input: Record<string, unknown>) => string;
  loadBenchmark: (name?: string, root?: string) => Record<string, unknown> | null;
}

export async function runStillnessCheck(opts: StillnessRunOptions) {
  const ffmpeg = resolveFfmpeg();
  if (!ffmpeg.available || !ffmpeg.path) {
    throw new Error('FFmpeg binary not available. Run "pnpm mv doctor" to inspect.');
  }
  const projectRoot = opts.projectRoot || process.cwd();
  const upstreamPath = path.resolve(projectRoot, 'scripts/stillness.mjs');
  const mod = (await import(pathToFileURL(upstreamPath).href)) as UpstreamStillnessModule;

  const gateOverrides: Record<string, number> = { ...mod.STILLNESS_DEFAULTS };
  if (opts.gates) {
    if (opts.gates.stillPixelDelta !== undefined) gateOverrides.pixelDelta = opts.gates.stillPixelDelta;
    if (opts.gates.stillAreaPct !== undefined) gateOverrides.stillAreaPct = opts.gates.stillAreaPct;
    if (opts.gates.stillRatioMax !== undefined) gateOverrides.ratioMax = opts.gates.stillRatioMax;
    if (opts.gates.stillSegmentMaxSec !== undefined) gateOverrides.segmentMaxSec = opts.gates.stillSegmentMaxSec;
    if (opts.gates.stillReviewSec !== undefined) gateOverrides.reviewSegmentSec = opts.gates.stillReviewSec;
    if (opts.gates.compHoldSec !== undefined) gateOverrides.compHoldSec = opts.gates.compHoldSec;
    if (opts.gates.compShareMax !== undefined) gateOverrides.compShareMax = opts.gates.compShareMax;
    if (opts.gates.compSegmentMaxSec !== undefined) gateOverrides.compSegmentMaxSec = opts.gates.compSegmentMaxSec;
    if (opts.gates.cutKeptMax !== undefined) gateOverrides.cutKeptMax = opts.gates.cutKeptMax;
  }

  const measured = mod.measureStillness(opts.videoPath, { ffmpeg: ffmpeg.path, gates: gateOverrides });
  const result = mod.scoreStillness({
    area: measured.area,
    fps: measured.fps,
    comp: measured.comp,
    cuts: measured.cuts,
    allowedCuts: opts.allowedCuts ?? [],
    readings: opts.readings ?? [],
    gates: gateOverrides,
  });

  const benchmark = opts.benchmark ? mod.loadBenchmark(opts.benchmark, projectRoot) : null;
  fs.mkdirSync(opts.outDir, { recursive: true });

  const report = {
    video: path.resolve(opts.videoPath),
    duration: Math.round(measured.duration * 1000) / 1000,
    ...result,
    benchmark: benchmark
      ? {
          id: benchmark.id,
          title: benchmark.title,
          ratio: (benchmark.stats as Record<string, unknown> | undefined)?.ratio ?? null,
          longestSec: (benchmark.stats as Record<string, unknown> | undefined)?.longestSec ?? null,
        }
      : null,
    area: measured.area.map((v) => Math.round(v * 1000) / 1000),
  };

  fs.writeFileSync(path.join(opts.outDir, 'stillness.json'), JSON.stringify(report, null, 2), 'utf8');
  fs.writeFileSync(
    path.join(opts.outDir, 'stillness.svg'),
    mod.stillnessSvg({
      area: measured.area,
      fps: measured.fps,
      comp: measured.comp,
      cuts: measured.cuts,
      allowedCuts: opts.allowedCuts ?? [],
      readings: opts.readings ?? [],
      title: path.basename(opts.videoPath),
      benchmark,
      gates: gateOverrides,
    }),
    'utf8',
  );
  mod.stillnessPng({
    area: measured.area,
    fps: measured.fps,
    comp: measured.comp,
    cuts: measured.cuts,
    allowedCuts: opts.allowedCuts ?? [],
    readings: opts.readings ?? [],
    benchmark,
    file: path.join(opts.outDir, 'stillness.png'),
    ffmpeg: ffmpeg.path,
    gates: gateOverrides,
  });

  return report;
}
