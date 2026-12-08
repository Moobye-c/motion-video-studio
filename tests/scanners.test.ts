import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { resolveFfmpeg } from '../src/lib/runtime.js';
import { scanFlicker } from '../src/audit/flicker.js';
import { scanLocalPop } from '../src/audit/local-pop.js';
import { lintSrtFile } from '../src/audit/srt-lint.js';
import { auditColorMetadata, auditSeam } from '../src/audit/seam-color.js';
import { runStillnessCheck } from '../src/audit/stillness.js';

function makeVideo(ffmpeg: string, args: string[], outPath: string) {
  const res = spawnSync(ffmpeg, ['-hide_banner', '-v', 'error', '-y', ...args, outPath], { windowsHide: true });
  if (res.status !== 0) {
    throw new Error(`FFmpeg fixture generation failed: ${res.stderr?.toString('utf8')}`);
  }
}

test('srt-lint preserves internal dots in decimals, versions, URLs, and filenames while flagging sentence punctuation', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-srt-'));
  try {
    const srt = path.join(tmp, 'test.srt');
    fs.writeFileSync(
      srt,
      `1\n00:00:00,200 --> 00:00:02,500\n升级到 v2.4.1 并打开 motion-kit.cjs\n\n2\n00:00:02,700 --> 00:00:05,200\n访问 https://example.com 阈值 3.14。\n`,
      'utf8',
    );
    const report = lintSrtFile(srt);
    assert.equal(report.cueCount, 2);
    assert.equal(report.errors.length, 0);
    assert.equal(report.warnings.length, 1);
    assert.ok(report.warnings[0].includes('Cue #2'));
    assert.equal(report.readingWindows.length, 2);
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test('flicker, local-pop, stillness, and seam-color scanners on synthetic FFmpeg MP4 fixtures', async () => {
  const ffmpeg = resolveFfmpeg();
  assert.equal(ffmpeg.available, true, 'ffmpeg-static must be available');
  const bin = ffmpeg.path!;
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-scan-'));

  try {
    // 1. Flickering clip: alternating black and white every frame at 15fps for 1s
    const flickerMp4 = path.join(tmp, 'flicker.mp4');
    makeVideo(
      bin,
      ['-f', 'lavfi', '-i', 'color=c=black:s=320x180:r=15:d=1.2', '-vf', "geq=lum='255*mod(N,2)':cb=128:cr=128", '-pix_fmt', 'yuv420p'],
      flickerMp4,
    );
    const flRes = scanFlicker(flickerMp4, { sampleFps: 15 });
    assert.equal(flRes.status, 'fail');
    assert.ok(flRes.events.length > 0);

    // 2. Local 1-frame pop clip: black background, then bright box appears permanently at frame 20 (30fps)
    const popMp4 = path.join(tmp, 'pop.mp4');
    makeVideo(
      bin,
      [
        '-f',
        'lavfi',
        '-i',
        'color=c=black:s=320x180:r=30:d=1.5',
        '-vf',
        "drawbox=x=100:y=40:w=120:h=80:color=white:t=fill:enable='gte(n,20)'",
        '-pix_fmt',
        'yuv420p',
      ],
      popMp4,
    );
    const popRes = scanLocalPop(popMp4, { sampleFps: 30 });
    assert.equal(popRes.status, 'warn');
    assert.ok(popRes.events.length > 0);

    // 3. Smooth continuous moving clip: traveling luminance wave -> passes stillness, flicker, and local-pop
    const smoothMp4 = path.join(tmp, 'smooth.mp4');
    makeVideo(
      bin,
      [
        '-f',
        'lavfi',
        '-i',
        'color=c=0x101830:s=320x180:r=30:d=3.0',
        '-vf',
        "geq=lum='128+100*sin(X*0.03-N*0.25)':cb=128:cr=128",
        '-pix_fmt',
        'yuv420p',
      ],
      smoothMp4,
    );
    const smoothFl = scanFlicker(smoothMp4);
    assert.equal(smoothFl.status, 'pass');
    const smoothPop = scanLocalPop(smoothMp4);
    assert.equal(smoothPop.events.length, 0);
    const stRes = await runStillnessCheck({
      videoPath: smoothMp4,
      outDir: path.join(tmp, 'st-out'),
      projectRoot: process.cwd(),
    });
    assert.equal(stRes.status, '通过');

    // 4. Seam & color check between smooth.mp4 and pop.mp4
    const meta = auditColorMetadata(smoothMp4);
    assert.equal(meta.width, 320);
    const seam = auditSeam(smoothMp4, popMp4, { outDir: path.join(tmp, 'seam-out'), generateClip: true });
    assert.equal(seam.colorConsistent, true);
    assert.ok(seam.seamClipPath && fs.existsSync(seam.seamClipPath));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
