import { z } from 'zod';

export const FlickerEventSchema = z.object({
  startSec: z.number().nonnegative(),
  endSec: z.number().nonnegative(),
  frameCount: z.number().int().positive(),
  peakBlockDiff: z.number().nonnegative(),
  globalReturnDiff: z.number().nonnegative(),
  region: z.string(),
});

export const LocalPopEventSchema = z.object({
  timeSec: z.number().nonnegative(),
  frameIndex: z.number().int().nonnegative(),
  blockCol: z.number().int().nonnegative(),
  blockRow: z.number().int().nonnegative(),
  jumpScore: z.number().nonnegative(),
  preDiff: z.number().nonnegative(),
  postDiff: z.number().nonnegative(),
});

export const ColorMetadataSchema = z.object({
  width: z.number().int().positive().nullable(),
  height: z.number().int().positive().nullable(),
  fps: z.number().positive().nullable(),
  durationSec: z.number().nonnegative().nullable(),
  codecName: z.string().nullable(),
  pixFmt: z.string().nullable(),
  colorRange: z.string().nullable(),
  colorSpace: z.string().nullable(),
  colorPrimaries: z.string().nullable(),
  colorTransfer: z.string().nullable(),
  warnings: z.array(z.string()).default([]),
});

export const SeamReportSchema = z.object({
  prevVideo: z.string(),
  nextVideo: z.string(),
  colorConsistent: z.boolean(),
  colorMismatches: z.array(z.string()).default([]),
  meanPixelDiff: z.number().nonnegative(),
  edgeKeptPct: z.number().min(0).max(100),
  prevLastFramePng: z.string().optional(),
  nextFirstFramePng: z.string().optional(),
  seamClipPath: z.string().optional(),
});

export const SrtLintReportSchema = z.object({
  srtPath: z.string(),
  cueCount: z.number().int().nonnegative(),
  errors: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
  readingWindows: z.array(
    z.object({
      t0: z.number().nonnegative(),
      t1: z.number().positive(),
      text: z.string(),
      cps: z.number().nonnegative(),
    }),
  ),
});

export const AuditReportSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  createdAt: z.string(),
  videoPath: z.string(),
  videoSha256: z.string(),
  overallStatus: z.enum(['pass', 'fail', 'incomplete']),
  hardFailures: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
  stillness: z.any().optional(),
  flicker: z
    .object({
      status: z.enum(['pass', 'fail']),
      sampledFps: z.number().positive(),
      frameCount: z.number().int().nonnegative(),
      events: z.array(FlickerEventSchema),
    })
    .optional(),
  localPop: z
    .object({
      status: z.enum(['pass', 'warn']),
      sampledFps: z.number().positive(),
      frameCount: z.number().int().nonnegative(),
      events: z.array(LocalPopEventSchema),
    })
    .optional(),
  color: ColorMetadataSchema.optional(),
  seam: SeamReportSchema.optional(),
  srtLint: SrtLintReportSchema.optional(),
  motionGates: z.any().optional(),
});

export type AuditReport = z.infer<typeof AuditReportSchema>;
export type FlickerEvent = z.infer<typeof FlickerEventSchema>;
export type LocalPopEvent = z.infer<typeof LocalPopEventSchema>;
export type ColorMetadata = z.infer<typeof ColorMetadataSchema>;
export type SeamReport = z.infer<typeof SeamReportSchema>;
export type SrtLintReport = z.infer<typeof SrtLintReportSchema>;
