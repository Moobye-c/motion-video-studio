import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { StoryboardSchema, DesignSpecSchema, ReworkTicketSchema } from '../src/schemas/index.js';
import { initEpisode, recordApproval, validateEpisode } from '../src/lib/episode-store.js';

test('StoryboardSchema rejects missing hook or missing framingChange', () => {
  const bad = StoryboardSchema.safeParse({
    episodeId: 'ep-test',
    segments: [
      {
        id: 'D01',
        title: 'Bad',
        hook: 'short',
        visualDelta: 'delta info',
        route: 'mg',
        durationSec: 4,
        compositionId: 'Demo-D01',
        beats: [
          {
            id: 'b1',
            at: 0.2,
            dur: 2,
            narration: 'hi',
            visualEvent: 'node enters',
            framingChange: 'no',
            cameraMove: 'push',
          },
        ],
      },
    ],
  });
  assert.equal(bad.success, false);
});

test('DesignSpecSchema enforces d1Policy.forbidPureOpacityFade === true', () => {
  const ok = DesignSpecSchema.parse({ theme: 'editorial-paper' });
  assert.equal(ok.d1Policy.forbidPureOpacityFade, true);

  const bad = DesignSpecSchema.safeParse({
    theme: 'tech-dark',
    d1Policy: { forbidPureOpacityFade: false },
  });
  assert.equal(bad.success, false);
});

test('ReworkTicketSchema validates structured review feedback', () => {
  const parsed = ReworkTicketSchema.parse({
    ticketId: 'rw-1',
    episodeId: 'demo',
    segmentId: 'D01',
    createdAt: new Date().toISOString(),
    items: [
      {
        id: 'i1',
        timestampSec: 1.5,
        rangeSec: [1.0, 2.5],
        userQuote: '这里入场太像纯淡入',
        violatedRuleOrGate: 'd1.noPureOpacityFade',
        keepItems: ['背景色', '字体'],
        actionableFix: '改为 clipPath 展开',
      },
    ],
  });
  assert.equal(parsed.segmentId, 'D01');
});

test('episode-store init, validate, approval, and SHA-256 drift detection', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mv-ep-'));
  try {
    initEpisode(tmp, { title: 'Test Ep', theme: 'blueprint' });
    const v1 = validateEpisode(tmp);
    assert.equal(v1.valid, true);
    assert.equal(v1.staleArtifacts.length, 0);

    const apr = recordApproval(tmp, {
      target: 'storyboard',
      aspect: 'storyboard',
      decision: 'approved',
      note: 'Reviewed hooks and framing sequence',
    });
    assert.ok(apr.contentHash && apr.contentHash.length === 64);

    // Mutate storyboard.json without re-approving -> drift detected!
    const sbPath = path.join(tmp, 'storyboard.json');
    fs.appendFileSync(sbPath, '\n', 'utf8');
    const v2 = validateEpisode(tmp);
    assert.ok(v2.staleArtifacts.includes('storyboard'));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});
