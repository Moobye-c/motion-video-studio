import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { AuditReportSchema, type AuditReport } from '../schemas/audit.schema.js';
import type { MotionGatesConfig } from '../schemas/design.schema.js';
import { runStillnessCheck, type StillnessWindow } from './stillness.js';
import { scanFlicker } from './flicker.js';
import { scanLocalPop } from './local-pop.js';
import { auditColorMetadata, auditSeam } from './seam-color.js';
import { lintSrtFile } from './srt-lint.js';

export interface FullAuditOptions {
  videoPath: string;
  outDir: string;
  projectRoot?: string;
  readings?: StillnessWindow[];
  allowedCuts?: number[];
  benchmark?: string;
  gates?: Partial<MotionGatesConfig>;
  prevVideoPath?: string;
  srtPath?: string;
  adapterPath?: string;
  generateSeamClip?: boolean;
}

export async function runFullAudit(opts: FullAuditOptions): Promise<{ report: AuditReport; exitCode: number }> {
  const videoPath = path.resolve(opts.videoPath);
  if (!fs.existsSync(videoPath)) {
    throw new Error(`Video not found: ${videoPath}`);
  }
  const projectRoot = opts.projectRoot || process.cwd();
  const outDir = path.resolve(opts.outDir);
  fs.mkdirSync(outDir, { recursive: true });

  const videoSha256 = crypto.createHash('sha256').update(fs.readFileSync(videoPath)).digest('hex');
  const hardFailures: string[] = [];
  const warnings: string[] = [];

  const color = auditColorMetadata(videoPath);
  warnings.push(...color.warnings);

  const srtLint = opts.srtPath ? lintSrtFile(opts.srtPath) : undefined;
  if (srtLint) {
    hardFailures.push(...srtLint.errors.map((e) => `[srt-lint] ${e}`));
    warnings.push(...srtLint.warnings.map((w) => `[srt-lint] ${w}`));
  }

  const combinedReadings = opts.readings ?? [];
  const stillnessDir = path.join(outDir, 'stillness');
  const stillness = await runStillnessCheck({
    videoPath,
    outDir: stillnessDir,
    readings: combinedReadings,
    allowedCuts: opts.allowedCuts,
    benchmark: opts.benchmark,
    gates: opts.gates,
    projectRoot,
  });

  if (stillness.status === '未通过') {
    for (const reason of stillness.reasons) hardFailures.push(`[stillness] ${reason}`);
  } else if (stillness.status === '无法测量') {
    hardFailures.push(`[stillness] Unable to measure stillness`);
  }
  for (const rev of stillness.review) warnings.push(`[stillness-review] ${rev}`);

  const flicker = scanFlicker(videoPath, {
    maxAllowedFrames: opts.gates?.flickerMaxFrames ?? 2,
  });
  if (flicker.status === 'fail') {
    hardFailures.push(
      `[flicker] Detected ${flicker.events.length} alternating-frame flicker event(s) (e.g. ${flicker.events[0].startSec}s-${flicker.events[0].endSec}s @ ${flicker.events[0].region}).`,
    );
  } else if (flicker.events.length > 0) {
    warnings.push(`[flicker] ${flicker.events.length} isolated 1-2 frame flash candidate(s) found.`);
  }

  const localPop = scanLocalPop(videoPath, {
    allowedCuts: opts.allowedCuts,
    readingWindows: combinedReadings,
  });
  for (const pop of localPop.events) {
    warnings.push(
      `[local-pop] Possible 1-frame pop at ${pop.timeSec}s block(${pop.blockCol},${pop.blockRow}) jump=${pop.jumpScore}.`,
    );
  }

  const seam = opts.prevVideoPath
    ? auditSeam(opts.prevVideoPath, videoPath, {
        outDir: path.join(outDir, 'seam'),
        generateClip: opts.generateSeamClip,
      })
    : undefined;
  if (seam && !seam.colorConsistent) {
    warnings.push(`[seam-color] Segment color metadata mismatch: ${seam.colorMismatches.join('; ')}`);
  }

  let motionGates: unknown;
  if (opts.adapterPath) {
    const adapterAbs = path.resolve(opts.adapterPath);
    const gatesScript = path.resolve(projectRoot, 'scripts/motion-gates.mjs');
    const gatesOut = path.join(outDir, 'motion-gates.json');
    const res = spawnSync(
      process.execPath,
      [gatesScript, '--adapter', adapterAbs, '--video', videoPath, '--out', gatesOut],
      { encoding: 'utf8', windowsHide: true },
    );
    if (fs.existsSync(gatesOut)) {
      motionGates = JSON.parse(fs.readFileSync(gatesOut, 'utf8'));
    }
    if (res.status === 2) {
      hardFailures.push(`[motion-gates] Upstream adapter gate check failed (see ${gatesOut}).`);
    } else if (res.status !== 0) {
      warnings.push(`[motion-gates] Adapter gate check exited with code ${res.status}.`);
    }
  }

  const overallStatus: AuditReport['overallStatus'] = hardFailures.length > 0 ? 'fail' : 'pass';
  const report = AuditReportSchema.parse({
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    videoPath,
    videoSha256,
    overallStatus,
    hardFailures,
    warnings,
    stillness,
    flicker,
    localPop,
    color,
    seam,
    srtLint,
    motionGates,
  });

  fs.writeFileSync(path.join(outDir, 'audit-report.json'), JSON.stringify(report, null, 2), 'utf8');
  return { report, exitCode: overallStatus === 'pass' ? 0 : 2 };
}
