import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { resolveBrowser, resolveFfmpeg, resolveFfprobe } from '../lib/runtime.js';
import { readEpisodeBundle, saveEpisodeState, sha256File } from '../lib/episode-store.js';

export interface RenderOptions {
  episodeDir: string;
  segmentId?: string;
  all?: boolean;
  quality?: 'preview' | 'final';
  themeId?: string;
  frames?: number[];
  gl?: 'angle' | 'swiftshader';
  outDir?: string;
  patchRange?: [number, number];
  baseVideo?: string;
  projectRoot?: string;
}

function nextVersionDir(rendersRoot: string, label: string): string {
  fs.mkdirSync(rendersRoot, { recursive: true });
  let v = 1;
  while (true) {
    const candidate = path.join(rendersRoot, `${label}-v${String(v).padStart(2, '0')}`);
    if (!fs.existsSync(candidate)) return candidate;
    v++;
  }
}

function probeKeyframes(ffprobePath: string, videoPath: string): number[] {
  const res = spawnSync(
    ffprobePath,
    [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-skip_frame',
      'nokey',
      '-show_entries',
      'frame=pts_time',
      '-of',
      'csv=p=0',
      videoPath,
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  if (res.error || res.status !== 0) {
    throw new Error(`FFprobe keyframe probe failed: ${res.stderr || res.error?.message}`);
  }
  return res.stdout
    .split(/\r?\n/)
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
}

function spliceClosedGop(opts: {
  ffmpegPath: string;
  ffprobePath: string;
  baseVideo: string;
  patchVideo: string;
  gopStart: number;
  gopEnd: number;
  durationSec: number;
  outVideo: string;
  workDir: string;
}) {
  const { ffmpegPath, baseVideo, patchVideo, gopStart, gopEnd, durationSec, outVideo, workDir } = opts;
  fs.mkdirSync(workDir, { recursive: true });
  const listLines: string[] = [];

  if (gopStart > 0.02) {
    const pre = path.join(workDir, 'pre.mp4');
    const r = spawnSync(
      ffmpegPath,
      ['-hide_banner', '-v', 'error', '-y', '-i', baseVideo, '-t', String(gopStart), '-c', 'copy', pre],
      { windowsHide: true },
    );
    if (r.status !== 0) throw new Error(`Failed slicing prefix GOP: ${r.stderr?.toString('utf8')}`);
    listLines.push(`file '${pre.replace(/'/g, "'\\''")}'`);
  }

  listLines.push(`file '${patchVideo.replace(/'/g, "'\\''")}'`);

  if (gopEnd < durationSec - 0.05) {
    const post = path.join(workDir, 'post.mp4');
    const r = spawnSync(
      ffmpegPath,
      ['-hide_banner', '-v', 'error', '-y', '-ss', String(gopEnd), '-i', baseVideo, '-c', 'copy', post],
      { windowsHide: true },
    );
    if (r.status !== 0) throw new Error(`Failed slicing suffix GOP: ${r.stderr?.toString('utf8')}`);
    listLines.push(`file '${post.replace(/'/g, "'\\''")}'`);
  }

  const concatTxt = path.join(workDir, 'concat.txt');
  fs.writeFileSync(concatTxt, listLines.join('\n') + '\n', 'utf8');
  const merge = spawnSync(
    ffmpegPath,
    ['-hide_banner', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-auto_convert', '0', '-i', concatTxt, '-c', 'copy', outVideo],
    { windowsHide: true },
  );
  if (merge.status !== 0) {
    throw new Error(`Closed-GOP concat failed: ${merge.stderr?.toString('utf8')}`);
  }
}

export async function renderEpisodeTarget(opts: RenderOptions) {
  const projectRoot = path.resolve(opts.projectRoot || process.cwd());
  const bundle = readEpisodeBundle(opts.episodeDir);
  const browser = resolveBrowser();
  if (!browser.available || !browser.path) {
    throw new Error('No Chrome/Edge browser found. Set REMOTION_BROWSER_EXECUTABLE or install Chrome.');
  }

  const ffmpeg = resolveFfmpeg();
  const ffprobe = resolveFfprobe();
  if (!ffmpeg.available || !ffmpeg.path || !ffprobe.available || !ffprobe.path) {
    throw new Error('FFmpeg / FFprobe unavailable. Run "pnpm mv doctor".');
  }

  // Provide FFmpeg/FFprobe binaries to Remotion via PATH prepend so Remotion uses bundled tools cleanly.
  const binDirs = [path.dirname(ffmpeg.path), path.dirname(ffprobe.path)];
  process.env.PATH = [...new Set(binDirs)].join(path.delimiter) + path.delimiter + (process.env.PATH || '');

  const { bundle: remotionBundle } = await import('@remotion/bundler');
  const { openBrowser, selectComposition, renderMedia, renderStill } = await import('@remotion/renderer');

  const targetSeg = opts.segmentId ? bundle.storyboard.segments.find((s) => s.id === opts.segmentId) : undefined;
  if (opts.segmentId && !targetSeg) {
    throw new Error(`Segment "${opts.segmentId}" not found in storyboard.json`);
  }

  const compositionId = targetSeg ? targetSeg.compositionId : 'Demo-Master';
  const label = targetSeg ? targetSeg.id : 'master';
  const outDir = opts.outDir ? path.resolve(opts.outDir) : nextVersionDir(path.join(bundle.dir, 'renders'), label);
  if (fs.existsSync(outDir) && fs.readdirSync(outDir).length > 0) {
    throw new Error(`Output directory already exists and is non-empty: ${outDir}`);
  }
  fs.mkdirSync(outDir, { recursive: true });

  const entryPoint = path.resolve(projectRoot, 'src/remotion/index.ts');
  const serveUrl = await remotionBundle({
    entryPoint,
    rootDir: projectRoot,
    outDir: path.join(outDir, '.bundle'),
    enableCaching: false,
    webpackOverride: (config) => ({
      ...config,
      resolve: {
        ...config.resolve,
        extensionAlias: {
          '.js': ['.ts', '.tsx', '.js'],
          '.jsx': ['.tsx', '.jsx'],
        },
      },
    }),
  });

  const gl = opts.gl ?? 'angle';
  const browserInstance = await openBrowser('chrome', {
    browserExecutable: browser.path,
    chromiumOptions: { gl },
    logLevel: 'error',
  });

  try {
    const inputProps = { themeId: opts.themeId ?? bundle.design.theme };
    const composition = await selectComposition({
      serveUrl,
      id: compositionId,
      inputProps,
      puppeteerInstance: browserInstance,
      browserExecutable: browser.path,
      chromiumOptions: { gl },
      logLevel: 'error',
    });

    const stillPaths: string[] = [];
    if (opts.frames?.length) {
      for (const f of opts.frames) {
        const stillOut = path.join(outDir, `f${String(f).padStart(4, '0')}.png`);
        await renderStill({
          serveUrl,
          composition,
          inputProps,
          frame: f,
          imageFormat: 'png',
          output: stillOut,
          puppeteerInstance: browserInstance,
          browserExecutable: browser.path,
          chromiumOptions: { gl },
          logLevel: 'error',
        });
        stillPaths.push(stillOut);
      }
    }

    const quality = opts.quality ?? 'preview';
    const crf = quality === 'final' ? 16 : 23;
    const jpegQuality = quality === 'final' ? 95 : 85;
    const outVideo = path.join(outDir, `${label}.mp4`);

    let patchMeta: Record<string, unknown> | null = null;
    if (opts.patchRange && opts.baseVideo) {
      const baseAbs = path.resolve(opts.baseVideo);
      const keyframes = probeKeyframes(ffprobe.path, baseAbs);
      const [reqStart, reqEnd] = opts.patchRange;
      const gopStart = [...keyframes].reverse().find((k) => k <= reqStart) ?? 0;
      const gopEnd = keyframes.find((k) => k >= reqEnd) ?? composition.durationInFrames / composition.fps;
      const fStart = Math.max(0, Math.floor(gopStart * composition.fps));
      const fEnd = Math.min(composition.durationInFrames - 1, Math.ceil(gopEnd * composition.fps) - 1);
      const patchFile = path.join(outDir, 'patch-window.mp4');

      await renderMedia({
        serveUrl,
        composition,
        inputProps,
        codec: 'h264',
        crf,
        imageFormat: 'jpeg',
        jpegQuality,
        concurrency: 2,
        frameRange: [fStart, fEnd],
        outputLocation: patchFile,
        puppeteerInstance: browserInstance,
        browserExecutable: browser.path,
        chromiumOptions: { gl },
        logLevel: 'error',
      });

      spliceClosedGop({
        ffmpegPath: ffmpeg.path,
        ffprobePath: ffprobe.path,
        baseVideo: baseAbs,
        patchVideo: patchFile,
        gopStart,
        gopEnd,
        durationSec: composition.durationInFrames / composition.fps,
        outVideo,
        workDir: path.join(outDir, '.gop-work'),
      });
      patchMeta = { baseVideo: baseAbs, requestedRange: opts.patchRange, gopWindow: [gopStart, gopEnd], frameRange: [fStart, fEnd] };
    } else {
      await renderMedia({
        serveUrl,
        composition,
        inputProps,
        codec: 'h264',
        crf,
        imageFormat: 'jpeg',
        jpegQuality,
        concurrency: 2,
        outputLocation: outVideo,
        puppeteerInstance: browserInstance,
        browserExecutable: browser.path,
        chromiumOptions: { gl },
        logLevel: 'error',
      });
    }

    const videoSha256 = sha256File(outVideo);
    const manifest = {
      schemaVersion: 1,
      createdAt: new Date().toISOString(),
      episodeId: bundle.episode.episodeId,
      target: label,
      compositionId,
      quality,
      themeId: inputProps.themeId,
      gl,
      width: composition.width,
      height: composition.height,
      fps: composition.fps,
      durationInFrames: composition.durationInFrames,
      videoPath: outVideo,
      videoSha256,
      stillPaths,
      patch: patchMeta,
    };
    const manifestPath = path.join(outDir, 'render-manifest.json');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

    const relVideo = path.relative(bundle.dir, outVideo).split(path.sep).join('/');
    if (targetSeg) {
      const segState = bundle.episode.segments.find((s) => s.id === targetSeg.id);
      if (segState) {
        segState.status = 'rendered';
        segState.latestRenderPath = relVideo;
        segState.renderVersion += 1;
      }
    } else {
      bundle.episode.artifacts['master'] = {
        id: 'master',
        path: relVideo,
        kind: 'master',
        sha256: videoSha256,
        dependsOn: ['storyboard', 'design'],
        updatedAt: new Date().toISOString(),
      };
    }
    saveEpisodeState(bundle, bundle.episode);

    return manifest;
  } finally {
    await browserInstance.close(true, 'error', false);
    fs.rmSync(path.join(outDir, '.bundle'), { recursive: true, force: true });
  }
}
