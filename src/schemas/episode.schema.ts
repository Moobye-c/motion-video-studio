import { z } from 'zod';
import { ThemeIdSchema } from './design.schema.js';

export const StageSchema = z.enum(['S01', 'S02', 'S03', 'S04', 'S05', 'S06', 'S07', 'S08', 'S09', 'S10']);

export const ArtifactRecordSchema = z.object({
  id: z.string().min(1),
  path: z.string().min(1),
  kind: z.enum(['script', 'narration', 'design', 'storyboard', 'segment-code', 'render', 'audit', 'subtitles', 'master']),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  dependsOn: z.array(z.string()).default([]),
  updatedAt: z.string(),
});

export const ApprovalRecordSchema = z.object({
  id: z.string().min(1),
  target: z.string().min(1),
  aspect: z.enum(['design', 'storyboard', 'pilot', 'segment', 'picture-lock', 'final']),
  decision: z.enum(['approved', 'delegated', 'rejected']),
  contentHash: z.string().optional(),
  note: z.string().min(1),
  timestamp: z.string(),
});

export const EpisodeSegmentStateSchema = z.object({
  id: z.string().regex(/^D\d{2,}$/),
  status: z.enum(['pending', 'in-progress', 'rendered', 'audited-pass', 'audited-fail', 'approved']).default('pending'),
  latestRenderPath: z.string().optional(),
  latestAuditPath: z.string().optional(),
  renderVersion: z.number().int().nonnegative().default(0),
});

export const EpisodeStateSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  episodeId: z.string().min(1),
  title: z.string().min(1),
  stage: StageSchema.default('S01'),
  theme: ThemeIdSchema.default('tech-dark'),
  allowedVisualLayers: z.array(z.enum(['mg', '3d', 'screen', 'generated'])).min(1).default(['mg', '3d']),
  output: z
    .object({
      width: z.number().int().positive().default(1280),
      height: z.number().int().positive().default(720),
      fps: z.number().int().positive().default(30),
    })
    .default({}),
  files: z
    .object({
      design: z.string().default('design.json'),
      storyboard: z.string().default('storyboard.json'),
      subtitles: z.string().optional(),
    })
    .default({}),
  segments: z.array(EpisodeSegmentStateSchema).default([]),
  artifacts: z.record(z.string(), ArtifactRecordSchema).default({}),
  approvals: z.array(ApprovalRecordSchema).default([]),
  updatedAt: z.string(),
});

export type EpisodeState = z.infer<typeof EpisodeStateSchema>;
export type ApprovalRecord = z.infer<typeof ApprovalRecordSchema>;
export type ArtifactRecord = z.infer<typeof ArtifactRecordSchema>;
