import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runDoctor } from '../lib/runtime.js';
import {
  getEpisodeStatus,
  initEpisode,
  readEpisodeBundle,
  recordApproval,
  saveEpisodeState,
  validateEpisode,
} from '../lib/episode-store.js';
import { ThemeIdSchema, type ApprovalRecord, type ThemeId } from '../schemas/index.js';
import { runFullAudit } from '../audit/index.js';
import { buildReviewStudioHtml } from '../review/build-review-studio.js';
import { renderEpisodeTarget } from '../render/remotion-runner.js';
import { buildWorkflowPlan } from '../orchestration/planner.js';

const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseArgs(argv: string[]) {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok.startsWith('--')) {
      const eq = tok.indexOf('=');
      if (eq !== -1) {
        flags[tok.slice(2, eq)] = tok.slice(eq + 1);
      } else {
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[tok.slice(2)] = next;
          i++;
        } else {
          flags[tok.slice(2)] = true;
        }
      }
    } else {
      positionals.push(tok);
    }
  }
  return { positionals, flags };
}

function parseReadingWindows(raw?: string) {
  if (!raw) return [];
  return raw
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((part) => {
      const [a, b] = part.split(':').map(Number);
      if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) {
        throw new Error(`Invalid reading window "${part}". Expected t0:t1`);
      }
      return { t0: a, t1: b };
    });
}

function parseCuts(raw?: string) {
  if (!raw) return [];
  return raw
    .split(/[,\s]+/)
    .filter(Boolean)
    .map((s) => {
      const n = Number(s);
      if (!Number.isFinite(n) || n < 0) throw new Error(`Invalid cut timestamp "${s}"`);
      return n;
    });
}

const HELP = `motion-cli (Motion Video Studio)
Usage:
  pnpm mv doctor
  pnpm mv init <episodeDir> [--title "..."] [--theme editorial-paper|tech-dark|clean-saas|blueprint] [--force]
  pnpm mv validate <episodeDir>
  pnpm mv status <episodeDir>
  pnpm mv next <episodeDir>
  pnpm mv approve <episodeDir> --target <id-or-path> --aspect <design|storyboard|pilot|segment|picture-lock|final> [--decision approved|delegated|rejected] --note "<evidence>"
  pnpm mv render <episodeDir> [--segment D01 | --all] [--quality preview|final] [--theme <id>] [--frames 0,30,60] [--gl angle|swiftshader] [--out <dir>] [--patch-range t0:t1 --base <prev.mp4>]
  pnpm mv audit <videoPath> [--out <dir>] [--reading t0:t1,...] [--cut t,...] [--benchmark ep08-d07-v04] [--prev <prev.mp4>] [--srt <file.srt>] [--adapter <adapter.cjs>] [--no-seam-clip]
  pnpm mv review <episodeDir> [--out <htmlPath>] [--compare <prevVideo>]
  pnpm mv workflow-plan <episodeDir> [--out <jsonPath>]`;

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  if (!cmd || cmd === '--help' || cmd === '-h' || cmd === 'help') {
    console.log(HELP);
    return;
  }
  const { positionals, flags } = parseArgs(rest);

  switch (cmd) {
    case 'doctor': {
      const report = runDoctor(PROJECT_ROOT);
      console.log(JSON.stringify(report, null, 2));
      process.exitCode = report.ok ? 0 : 1;
      return;
    }

    case 'init': {
      const dir = positionals[0];
      if (!dir) throw new Error('Missing <episodeDir>');
      const theme = typeof flags.theme === 'string' ? ThemeIdSchema.parse(flags.theme) : undefined;
      const bundle = initEpisode(dir, {
        title: typeof flags.title === 'string' ? flags.title : undefined,
        theme,
        force: flags.force === true,
      });
      console.log(JSON.stringify({ ok: true, dir: bundle.dir, episodeId: bundle.episode.episodeId, theme: bundle.design.theme }, null, 2));
      return;
    }

    case 'validate': {
      const dir = positionals[0];
      if (!dir) throw new Error('Missing <episodeDir>');
      const res = validateEpisode(dir);
      console.log(JSON.stringify(res, null, 2));
      process.exitCode = res.valid ? 0 : 1;
      return;
    }

    case 'status': {
      const dir = positionals[0];
      if (!dir) throw new Error('Missing <episodeDir>');
      console.log(JSON.stringify(getEpisodeStatus(dir), null, 2));
      return;
    }

    case 'next': {
      const dir = positionals[0];
      if (!dir) throw new Error('Missing <episodeDir>');
      const st = getEpisodeStatus(dir);
      console.log(JSON.stringify({ episodeId: st.episodeId, stage: st.stage, nextAction: st.nextAction }, null, 2));
      return;
    }

    case 'approve': {
      const dir = positionals[0];
      if (!dir || typeof flags.target !== 'string' || typeof flags.aspect !== 'string' || typeof flags.note !== 'string') {
        throw new Error('Usage: approve <episodeDir> --target <id> --aspect <aspect> --note "<evidence>"');
      }
      const rec = recordApproval(dir, {
        target: flags.target,
        aspect: flags.aspect as ApprovalRecord['aspect'],
        decision: (typeof flags.decision === 'string' ? flags.decision : 'approved') as ApprovalRecord['decision'],
        note: flags.note,
      });
      console.log(JSON.stringify({ ok: true, approval: rec }, null, 2));
      return;
    }

    case 'render': {
      const dir = positionals[0];
      if (!dir) throw new Error('Missing <episodeDir>');
      const frames =
        typeof flags.frames === 'string'
          ? flags.frames.split(/[,\s]+/).filter(Boolean).map(Number)
          : undefined;
      const patchRange =
        typeof flags['patch-range'] === 'string'
          ? (flags['patch-range'].split(':').map(Number) as [number, number])
          : undefined;

      const manifest = await renderEpisodeTarget({
        episodeDir: dir,
        segmentId: typeof flags.segment === 'string' ? flags.segment : undefined,
        all: flags.all === true,
        quality: flags.quality === 'final' ? 'final' : 'preview',
        themeId: typeof flags.theme === 'string' ? (flags.theme as ThemeId) : undefined,
        frames,
        gl: flags.gl === 'swiftshader' ? 'swiftshader' : 'angle',
        outDir: typeof flags.out === 'string' ? flags.out : undefined,
        patchRange,
        baseVideo: typeof flags.base === 'string' ? flags.base : undefined,
        projectRoot: PROJECT_ROOT,
      });
      console.log(JSON.stringify(manifest, null, 2));
      return;
    }

    case 'audit': {
      const videoPath = positionals[0];
      if (!videoPath) throw new Error('Missing <videoPath>');
      const outDir =
        typeof flags.out === 'string'
          ? path.resolve(flags.out)
          : path.join(path.dirname(path.resolve(videoPath)), 'audit');

      const { report, exitCode } = await runFullAudit({
        videoPath,
        outDir,
        projectRoot: PROJECT_ROOT,
        readings: typeof flags.reading === 'string' ? parseReadingWindows(flags.reading) : [],
        allowedCuts: typeof flags.cut === 'string' ? parseCuts(flags.cut) : [],
        benchmark: typeof flags.benchmark === 'string' ? flags.benchmark : undefined,
        prevVideoPath: typeof flags.prev === 'string' ? flags.prev : undefined,
        srtPath: typeof flags.srt === 'string' ? flags.srt : undefined,
        adapterPath: typeof flags.adapter === 'string' ? flags.adapter : undefined,
        generateSeamClip: flags['no-seam-clip'] !== true,
      });

      // Optionally link audit report back into episode.json if --episode & --segment provided
      if (typeof flags.episode === 'string' && typeof flags.segment === 'string') {
        const bundle = readEpisodeBundle(flags.episode);
        const seg = bundle.episode.segments.find((s) => s.id === flags.segment);
        if (seg) {
          seg.latestAuditPath = path.relative(bundle.dir, path.join(outDir, 'audit-report.json')).split(path.sep).join('/');
          seg.status = report.overallStatus === 'pass' ? 'audited-pass' : 'audited-fail';
          saveEpisodeState(bundle, bundle.episode);
        }
      }

      console.log(JSON.stringify(report, null, 2));
      process.exitCode = exitCode;
      return;
    }

    case 'review': {
      const dir = positionals[0];
      if (!dir) throw new Error('Missing <episodeDir>');
      const bundle = readEpisodeBundle(dir);
      const res = buildReviewStudioHtml(bundle, {
        outHtmlPath: typeof flags.out === 'string' ? flags.out : undefined,
        comparePath: typeof flags.compare === 'string' ? flags.compare : undefined,
      });
      console.log(JSON.stringify({ ok: true, ...res }, null, 2));
      return;
    }

    case 'workflow-plan': {
      const dir = positionals[0];
      if (!dir) throw new Error('Missing <episodeDir>');
      const defaultOut = path.join(path.resolve(dir), '_work/workflow-plan.json');
      const outPath = typeof flags.out === 'string' ? flags.out : defaultOut;
      const plan = buildWorkflowPlan(dir, outPath);
      console.log(JSON.stringify({ ok: true, outPath, batches: plan.batches, taskCount: plan.tasks.length }, null, 2));
      return;
    }

    default:
      throw new Error(`Unknown command "${cmd}". Run "pnpm mv --help".`);
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exitCode = 1;
});
