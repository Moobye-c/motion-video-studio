import { z } from 'zod';

export const ThemeIdSchema = z.enum(['editorial-paper', 'tech-dark', 'clean-saas', 'blueprint']);
export type ThemeId = z.infer<typeof ThemeIdSchema>;

export const D1ExceptionSchema = z.object({
  objectId: z.string().min(1),
  timeRangeSec: z.tuple([z.number().nonnegative(), z.number().positive()]),
  reason: z.string().min(3),
  approvedBy: z.string().min(1).optional(),
});

export const MotionGatesConfigSchema = z.object({
  stillPixelDelta: z.number().positive().default(6),
  stillAreaPct: z.number().positive().default(0.5),
  stillRatioMax: z.number().min(0).max(1).default(0.5),
  stillSegmentMaxSec: z.number().positive().default(2.0),
  stillReviewSec: z.number().positive().default(1.5),
  compHoldSec: z.number().positive().default(2.0),
  compShareMax: z.number().min(0).max(1).default(0.2),
  compSegmentMaxSec: z.number().positive().default(4.0),
  cutKeptMax: z.number().min(0).max(1).default(0.3),
  flickerMaxFrames: z.number().int().nonnegative().default(2),
});

export const DesignSpecSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  theme: ThemeIdSchema,
  paletteOverrides: z.record(z.string(), z.string()).optional(),
  typography: z
    .object({
      headingFont: z.string().min(1).default('Segoe UI, Microsoft YaHei, sans-serif'),
      bodyFont: z.string().min(1).default('Segoe UI, Microsoft YaHei, sans-serif'),
      monoFont: z.string().min(1).default('JetBrains Mono, Consolas, monospace'),
    })
    .default({}),
  d1Policy: z
    .object({
      forbidPureOpacityFade: z.literal(true).default(true),
      allowedExceptions: z.array(D1ExceptionSchema).default([]),
    })
    .default({}),
  motionGates: MotionGatesConfigSchema.default({}),
  notes: z.string().optional(),
});

export type DesignSpec = z.infer<typeof DesignSpecSchema>;
export type MotionGatesConfig = z.infer<typeof MotionGatesConfigSchema>;
