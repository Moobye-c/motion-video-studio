import { z } from 'zod';

export const RouteSchema = z.enum(['mg', '3d', 'screen', 'hybrid']);

export const ReadingWindowSchema = z
  .object({
    t0: z.number().nonnegative(),
    t1: z.number().positive(),
    reason: z.string().min(2),
  })
  .refine((w) => w.t1 > w.t0, { message: 'Reading window t1 must be greater than t0' });

export const StoryBeatSchema = z.object({
  id: z.string().min(1),
  at: z.number().nonnegative(),
  dur: z.number().positive(),
  narration: z.string().min(1, 'Beat must carry narration or explicit silent cue'),
  visualEvent: z.string().min(4, 'Beat must state the concrete visual event'),
  framingChange: z.string().min(4, 'Every semantic beat must specify a framing/composition change'),
  cameraMove: z.string().min(2, 'Specify camera movement or how fixed camera changes composition'),
  verifyQuestion: z.string().optional(),
});

export const SpatialShotRowSchema = z.object({
  segmentId: z.string().regex(/^D\d{2,}$/),
  sentence: z.string().min(1),
  cameraPath: z.string().min(2),
  visualGain: z.string().min(2),
  readingCost: z.string().min(2),
  decision: z.enum(['adopt', 'skip']),
  durationSec: z.number().nonnegative(),
  reason: z.string().optional(),
});

export const StorySegmentSchema = z.object({
  id: z.string().regex(/^D\d{2,}$/, 'Segment id must look like D01, D02, ...'),
  title: z.string().min(2),
  hook: z.string().min(8, 'Every segment must define a concrete 看点 (hook) before coding'),
  visualDelta: z.string().min(4, 'Define what new visual information this segment adds over audio'),
  route: RouteSchema,
  durationSec: z.number().positive(),
  compositionId: z.string().min(1),
  batch: z.number().int().min(1).default(1),
  dependsOn: z.array(z.string()).default([]),
  sharedObjects: z.array(z.string()).default([]),
  readingWindows: z.array(ReadingWindowSchema).default([]),
  allowedCuts: z.array(z.number().nonnegative()).default([]),
  beats: z.array(StoryBeatSchema).min(1, 'Segment must contain at least one beat'),
});

export const StoryboardSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  episodeId: z.string().min(1),
  spatialShots: z.array(SpatialShotRowSchema).default([]),
  segments: z.array(StorySegmentSchema).min(1),
});

export type StoryBeat = z.infer<typeof StoryBeatSchema>;
export type StorySegment = z.infer<typeof StorySegmentSchema>;
export type Storyboard = z.infer<typeof StoryboardSchema>;
