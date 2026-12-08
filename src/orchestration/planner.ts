import fs from 'node:fs';
import path from 'node:path';
import { readEpisodeBundle } from '../lib/episode-store.js';

export interface SegmentTaskSpec {
  segmentId: string;
  title: string;
  batch: number;
  route: string;
  compositionId: string;
  durationSec: number;
  hook: string;
  visualDelta: string;
  dependsOn: string[];
  exclusiveWriteScopes: string[];
  readingWindows: { t0: number; t1: number; reason: string }[];
  allowedCuts: number[];
  renderCommand: string;
  auditCommand: string;
  workerPrompt: string;
}

export interface WorkflowExecutionPlan {
  schemaVersion: 1;
  generatedAt: string;
  episodeDir: string;
  episodeId: string;
  theme: string;
  sharedContract: {
    output: { width: number; height: number; fps: number };
    d1ForbidPureOpacityFade: boolean;
    sharedComponentsDir: string;
    motionKitDir: string;
  };
  batches: { batch: number; segmentIds: string[] }[];
  tasks: SegmentTaskSpec[];
  masterAssembly: {
    compositionId: string;
    renderCommand: string;
    reviewCommand: string;
  };
}

export function buildWorkflowPlan(episodeDir: string, outPath?: string): WorkflowExecutionPlan {
  const bundle = readEpisodeBundle(episodeDir);

  const tasks: SegmentTaskSpec[] = bundle.storyboard.segments.map((seg) => {
    const segOutAudit = `episodes/${bundle.episode.episodeId}/qa/${seg.id}`;
    const readingArg =
      seg.readingWindows.length > 0
        ? ` --reading ${seg.readingWindows.map((r) => `${r.t0}:${r.t1}`).join(',')}`
        : '';
    const cutArg = seg.allowedCuts.length > 0 ? ` --cut ${seg.allowedCuts.join(',')}` : '';

    const exclusiveWriteScopes = [
      `src/remotion/segments/*${seg.id}*.tsx`,
      `${bundle.dir}/segments/${seg.id}/`,
      `${bundle.dir}/qa/${seg.id}/`,
    ];

    const renderCommand = `pnpm mv render "${bundle.dir}" --segment ${seg.id} --quality preview`;
    const auditCommand = `pnpm mv audit "<rendered-${seg.id}.mp4>" --out "${path.join(bundle.dir, 'qa', seg.id)}"${readingArg}${cutArg}`;

    const workerPrompt = [
      `Own ONLY segment ${seg.id} (${seg.title}) for episode "${bundle.episode.episodeId}".`,
      `Hook (看点): ${seg.hook}`,
      `Visual Delta: ${seg.visualDelta}`,
      `Route: ${seg.route} | Duration: ${seg.durationSec}s | Composition: ${seg.compositionId} | Theme: ${bundle.design.theme}`,
      `Exclusive write scopes: ${exclusiveWriteScopes.join(', ')}. Do NOT edit episode.json, design.json, or other segments.`,
      `Beats:\n${seg.beats.map((b) => `- [${b.id} @ ${b.at}s, ${b.dur}s] ${b.visualEvent} | Framing: ${b.framingChange} | Camera: ${b.cameraMove}`).join('\n')}`,
      `Requirements: Use src/motion-kit primitives (chain, LAG, cameraTiming, ease.camera). Strictly obey D1 (no pure opacity fades).`,
      `Verify by running: ${renderCommand}, then run pnpm mv audit on the output MP4. Fix any hardFailures before finishing.`,
      `Suggested QA dir: ${segOutAudit}`,
    ].join('\n');

    return {
      segmentId: seg.id,
      title: seg.title,
      batch: seg.batch,
      route: seg.route,
      compositionId: seg.compositionId,
      durationSec: seg.durationSec,
      hook: seg.hook,
      visualDelta: seg.visualDelta,
      dependsOn: seg.dependsOn,
      exclusiveWriteScopes,
      readingWindows: seg.readingWindows,
      allowedCuts: seg.allowedCuts,
      renderCommand,
      auditCommand,
      workerPrompt,
    };
  });

  const batchMap = new Map<number, string[]>();
  for (const t of tasks) {
    const arr = batchMap.get(t.batch) ?? [];
    arr.push(t.segmentId);
    batchMap.set(t.batch, arr);
  }
  const batches = [...batchMap.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([batch, segmentIds]) => ({ batch, segmentIds }));

  const plan: WorkflowExecutionPlan = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    episodeDir: bundle.dir,
    episodeId: bundle.episode.episodeId,
    theme: bundle.design.theme,
    sharedContract: {
      output: bundle.episode.output,
      d1ForbidPureOpacityFade: bundle.design.d1Policy.forbidPureOpacityFade,
      sharedComponentsDir: 'src/components/',
      motionKitDir: 'src/motion-kit/',
    },
    batches,
    tasks,
    masterAssembly: {
      compositionId: 'Demo-Master',
      renderCommand: `pnpm mv render "${bundle.dir}" --all --quality preview`,
      reviewCommand: `pnpm mv review "${bundle.dir}"`,
    },
  };

  if (outPath) {
    const abs = path.resolve(outPath);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, JSON.stringify(plan, null, 2) + '\n', 'utf8');
  }

  return plan;
}
