import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { buildWorkflowPlan } from '../src/orchestration/planner.js';
import { initEpisode, readEpisodeBundle } from '../src/lib/episode-store.js';
import { buildReviewStudioHtml } from '../src/review/build-review-studio.js';

test('buildWorkflowPlan generates exclusive scopes and batches', () => {
  const demoDir = path.resolve(process.cwd(), 'episodes/demo-studio');
  const plan = buildWorkflowPlan(demoDir);
  assert.equal(plan.episodeId, 'demo-studio');
  assert.equal(plan.batches.length, 2);
  assert.deepEqual(plan.batches[0].segmentIds, ['D01']);
  assert.deepEqual(plan.batches[1].segmentIds, ['D02', 'D03']);
  assert.ok(plan.tasks[0].exclusiveWriteScopes.some((s) => s.includes('D01')));
});

test('buildReviewStudioHtml creates standalone HTML with embedded beats and ticket builder', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-rev-'));
  try {
    initEpisode(tmp, { title: 'Review Test', theme: 'clean-saas' });
    const bundle = readEpisodeBundle(tmp);
    const outHtml = path.join(tmp, 'qa/review-studio/index.html');
    const res = buildReviewStudioHtml(bundle, { outHtmlPath: outHtml });
    assert.equal(res.segmentCount, 1);
    assert.equal(fs.existsSync(outHtml), true);
    const html = fs.readFileSync(outHtml, 'utf8');
    assert.ok(html.includes('Review Test'));
    assert.ok(html.includes('rework-ticket.json'));
    assert.ok(html.includes('timelineSvg'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
