import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  ApprovalRecordSchema,
  DesignSpecSchema,
  EpisodeStateSchema,
  StoryboardSchema,
  formatZodErrors,
  type ApprovalRecord,
  type DesignSpec,
  type EpisodeState,
  type Storyboard,
  type ThemeId,
} from '../schemas/index.js';
import { chain } from '../motion-kit/kit.js';

export function sha256Bytes(buf: Buffer | string): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function sha256File(filePath: string): string {
  return sha256Bytes(fs.readFileSync(filePath));
}

function readJson(filePath: string): unknown {
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  return JSON.parse(raw);
}

function writeJson(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

export interface EpisodeBundle {
  dir: string;
  episodePath: string;
  designPath: string;
  storyboardPath: string;
  episode: EpisodeState;
  design: DesignSpec;
  storyboard: Storyboard;
}

export function initEpisode(
  episodeDir: string,
  opts: { title?: string; theme?: ThemeId; episodeId?: string; force?: boolean } = {},
): EpisodeBundle {
  const dir = path.resolve(episodeDir);
  const episodeId = opts.episodeId || path.basename(dir).replace(/[^a-zA-Z0-9_-]/g, '-');
  const title = opts.title || `Episode ${episodeId}`;
  const theme: ThemeId = opts.theme || 'tech-dark';

  const episodePath = path.join(dir, 'episode.json');
  if (fs.existsSync(episodePath) && !opts.force) {
    throw new Error(`Episode already exists at ${episodePath}. Pass --force to reinitialize.`);
  }

  for (const sub of ['segments', 'renders', 'qa', '_work']) {
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
  }

  const design: DesignSpec = DesignSpecSchema.parse({
    schemaVersion: 1,
    theme,
    notes: 'Edit paletteOverrides / motionGates / d1Policy exceptions as needed.',
  });

  const storyboard: Storyboard = StoryboardSchema.parse({
    schemaVersion: 1,
    episodeId,
    spatialShots: [
      {
        segmentId: 'D01',
        sentence: 'Opening visual explanation',
        cameraPath: '2.5D curved push-in from wide context to main card',
        visualGain: 'Shows spatial hierarchy between source input and processed node',
        readingCost: 'Hold camera steady on final key-term window',
        decision: 'adopt',
        durationSec: 6,
      },
    ],
    segments: [
      {
        id: 'D01',
        title: 'Opening Pipeline',
        hook: 'Input packet travels along curved rail and triggers downstream card reaction',
        visualDelta: 'Demonstrates causal trigger and lagging follower response',
        route: 'mg',
        durationSec: 6,
        compositionId: 'Demo-D01',
        batch: 1,
        dependsOn: [],
        sharedObjects: ['pipeline-card'],
        readingWindows: [],
        allowedCuts: [],
        beats: [
          {
            id: 'b1',
            at: 0.5,
            dur: 2.2,
            narration: 'First, the input enters the pipeline and triggers processing.',
            visualEvent: 'Input card unfolds from clip-mask and sends pulse down path',
            framingChange: 'Wide establishing 2.5D view pushes toward active pipeline node',
            cameraMove: 'createCameraMove with ease.camera arc',
            verifyQuestion: 'Is the cause clearly visible before the downstream reaction?',
          },
          {
            id: 'b2',
            at: 2.8,
            dur: 2.8,
            narration: 'Once processed, the output snaps into place and pulls back to overview.',
            visualEvent: 'Output card pops via actionEnvelope while downstream tray reacts with LAG.near',
            framingChange: 'Handoff camera pulls back to show full input-to-output system',
            cameraMove: 'handoffCamera to overview framing',
          },
        ],
      },
    ],
  });

  const designPath = path.join(dir, 'design.json');
  const storyboardPath = path.join(dir, 'storyboard.json');
  const srtPath = path.join(dir, 'subtitles.srt');

  writeJson(designPath, design);
  writeJson(storyboardPath, storyboard);
  if (!fs.existsSync(srtPath)) {
    fs.writeFileSync(
      srtPath,
      `1\n00:00:00,300 --> 00:00:02,700\nFirst, the input enters the pipeline\n\n2\n00:00:02,800 --> 00:00:05,700\nOutput snaps into place in overview\n`,
      'utf8',
    );
  }

  const now = new Date().toISOString();
  const episode: EpisodeState = EpisodeStateSchema.parse({
    schemaVersion: 1,
    episodeId,
    title,
    stage: 'S04',
    theme,
    allowedVisualLayers: ['mg', '3d'],
    output: { width: 1280, height: 720, fps: 30 },
    files: { design: 'design.json', storyboard: 'storyboard.json', subtitles: 'subtitles.srt' },
    segments: storyboard.segments.map((s) => ({ id: s.id, status: 'pending', renderVersion: 0 })),
    artifacts: {
      design: { id: 'design', path: 'design.json', kind: 'design', sha256: sha256File(designPath), dependsOn: [], updatedAt: now },
      storyboard: { id: 'storyboard', path: 'storyboard.json', kind: 'storyboard', sha256: sha256File(storyboardPath), dependsOn: ['design'], updatedAt: now },
    },
    approvals: [],
    updatedAt: now,
  });

  writeJson(episodePath, episode);
  return { dir, episodePath, designPath, storyboardPath, episode, design, storyboard };
}

export function readEpisodeBundle(episodeDir: string): EpisodeBundle {
  const dir = path.resolve(episodeDir);
  const episodePath = path.join(dir, 'episode.json');
  if (!fs.existsSync(episodePath)) {
    throw new Error(`Missing episode.json in ${dir}`);
  }
  const epRes = EpisodeStateSchema.safeParse(readJson(episodePath));
  if (!epRes.success) {
    throw new Error(`Invalid episode.json:\n${formatZodErrors(epRes.error).join('\n')}`);
  }
  const episode = epRes.data;
  const designPath = path.resolve(dir, episode.files.design);
  const storyboardPath = path.resolve(dir, episode.files.storyboard);

  const designRes = DesignSpecSchema.safeParse(readJson(designPath));
  if (!designRes.success) {
    throw new Error(`Invalid design.json:\n${formatZodErrors(designRes.error).join('\n')}`);
  }
  const storyRes = StoryboardSchema.safeParse(readJson(storyboardPath));
  if (!storyRes.success) {
    throw new Error(`Invalid storyboard.json:\n${formatZodErrors(storyRes.error).join('\n')}`);
  }

  return {
    dir,
    episodePath,
    designPath,
    storyboardPath,
    episode,
    design: designRes.data,
    storyboard: storyRes.data,
  };
}

export interface ValidationResult {
  valid: boolean;
  episodeId: string;
  errors: string[];
  warnings: string[];
  staleArtifacts: string[];
  beatGaps: { segmentId: string; gaps: { start: number; end: number; duration: number }[] }[];
}

export function validateEpisode(episodeDir: string): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const staleArtifacts: string[] = [];
  const beatGaps: ValidationResult['beatGaps'] = [];

  let bundle: EpisodeBundle;
  try {
    bundle = readEpisodeBundle(episodeDir);
  } catch (err) {
    return {
      valid: false,
      episodeId: path.basename(path.resolve(episodeDir)),
      errors: [err instanceof Error ? err.message : String(err)],
      warnings,
      staleArtifacts,
      beatGaps,
    };
  }

  for (const [id, rec] of Object.entries(bundle.episode.artifacts)) {
    const abs = path.resolve(bundle.dir, rec.path);
    if (!fs.existsSync(abs)) {
      errors.push(`Registered artifact "${id}" missing on disk: ${rec.path}`);
      continue;
    }
    const currentHash = sha256File(abs);
    if (currentHash !== rec.sha256) {
      staleArtifacts.push(id);
      warnings.push(`Artifact "${id}" (${rec.path}) modified since last lock; re-approval or re-sync recommended.`);
    }
  }

  const segIds = new Set(bundle.storyboard.segments.map((s) => s.id));
  for (const seg of bundle.storyboard.segments) {
    for (const dep of seg.dependsOn) {
      if (!segIds.has(dep)) errors.push(`Segment ${seg.id} depends on unknown segment ${dep}`);
    }
    const chained = chain(
      seg.beats.map((b) => ({ id: b.id, at: b.at, dur: b.dur })),
      { duration: seg.durationSec, minGap: 0.5 },
    );
    const uncoveredGaps = chained.gaps.filter(
      (g) => !seg.readingWindows.some((rw) => rw.t0 <= g.start + 0.05 && rw.t1 >= g.end - 0.05),
    );
    if (uncoveredGaps.length > 0) {
      beatGaps.push({ segmentId: seg.id, gaps: uncoveredGaps });
      warnings.push(
        `Segment ${seg.id} has ${uncoveredGaps.length} dead-air gap(s) >= 0.5s not covered by readingWindows (fill with secondary motion, anticipation, or camera move).`,
      );
    }
  }

  return {
    valid: errors.length === 0,
    episodeId: bundle.episode.episodeId,
    errors,
    warnings,
    staleArtifacts,
    beatGaps,
  };
}

export function saveEpisodeState(bundle: EpisodeBundle, nextState: EpisodeState): EpisodeState {
  const parsed = EpisodeStateSchema.parse({
    ...nextState,
    updatedAt: new Date().toISOString(),
  });
  writeJson(bundle.episodePath, parsed);
  return parsed;
}

export function recordApproval(
  episodeDir: string,
  opts: { target: string; aspect: ApprovalRecord['aspect']; decision?: ApprovalRecord['decision']; note: string },
): ApprovalRecord {
  const bundle = readEpisodeBundle(episodeDir);
  const artifact = bundle.episode.artifacts[opts.target];
  let contentHash: string | undefined;
  const candidatePath = artifact ? path.resolve(bundle.dir, artifact.path) : path.resolve(bundle.dir, opts.target);
  if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
    contentHash = sha256File(candidatePath);
  }
  const record = ApprovalRecordSchema.parse({
    id: `apr-${Date.now()}`,
    target: opts.target,
    aspect: opts.aspect,
    decision: opts.decision ?? 'approved',
    contentHash,
    note: opts.note,
    timestamp: new Date().toISOString(),
  });
  bundle.episode.approvals.push(record);
  if (artifact && contentHash) {
    artifact.sha256 = contentHash;
    artifact.updatedAt = record.timestamp;
  }
  saveEpisodeState(bundle, bundle.episode);
  return record;
}

export function getEpisodeStatus(episodeDir: string) {
  const bundle = readEpisodeBundle(episodeDir);
  const validation = validateEpisode(episodeDir);
  const pendingSegments = bundle.episode.segments.filter((s) => s.status !== 'approved' && s.status !== 'audited-pass');
  const failedSegments = bundle.episode.segments.filter((s) => s.status === 'audited-fail');

  let nextAction = 'Ready for final delivery or review.';
  if (!validation.valid) {
    nextAction = `Fix schema/file errors first: ${validation.errors[0]}`;
  } else if (failedSegments.length > 0) {
    nextAction = `Repair failed audit gates in segment(s): ${failedSegments.map((s) => s.id).join(', ')}`;
  } else if (pendingSegments.length > 0) {
    nextAction = `Render & audit segment(s): ${pendingSegments.map((s) => s.id).join(', ')} (or run workflows/produce_episode.py)`;
  } else if (!bundle.episode.approvals.some((a) => a.aspect === 'picture-lock' && a.decision === 'approved')) {
    nextAction = `Generate Review Studio (pnpm mv review "${bundle.dir}") and obtain human picture-lock approval.`;
  }

  return {
    episodeId: bundle.episode.episodeId,
    title: bundle.episode.title,
    stage: bundle.episode.stage,
    theme: bundle.design.theme,
    output: bundle.episode.output,
    segments: bundle.episode.segments,
    approvalsCount: bundle.episode.approvals.length,
    validation,
    nextAction,
  };
}
