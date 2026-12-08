import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LAG,
  actionEnvelope,
  chain,
  createCameraMove,
  cubicPath,
  dampedStep,
  drop,
  ease,
  findGaps,
  followCamera,
  handoffCamera,
  makeCamera,
  press,
  projectPlane,
  sway,
} from '../src/motion-kit/index.js';

test('ease curves respect bounds [0,1]', () => {
  for (const fn of [ease.camera, ease.reveal, ease.travel, ease.process, ease.leave, ease.fall]) {
    assert.equal(fn(0), 0);
    assert.equal(fn(1), 1);
    const mid = fn(0.5);
    assert.ok(mid > 0 && mid < 1);
  }
});

test('chain overlaps short gaps and findGaps catches dead air >= 0.5s', () => {
  const res = chain(
    [
      { id: 'b1', at: 0.2, dur: 1.5 },
      { id: 'b2', at: 1.9, dur: 1.5 },
      { id: 'b3', at: 4.5, dur: 1.2 },
    ],
    { duration: 6.0, minGap: 0.5 },
  );
  assert.equal(res.windows.length, 3);
  assert.ok(res.windows[0].end > res.windows[1].start);
  assert.ok(res.gaps.some((g) => g.duration >= 0.5));
  assert.equal(findGaps([{ id: 'x', start: 0, end: 6 }], { from: 0, to: 6, minGap: 0.5 }).length, 0);
});

test('physics primitives return bounded responses', () => {
  assert.equal(dampedStep(0), 0);
  assert.ok(dampedStep(0.3) > 0.5);
  assert.equal(sway(0), 0);
  assert.ok(Math.abs(sway(0.1)) > 0);
  assert.equal(press(0), 0);
  assert.ok(press(0.05) > 0.4);
  assert.equal(actionEnvelope(0.5, 1.0), 0);
  const dBefore = drop(0.1, 0.2, 0.6, 100);
  assert.equal(dBefore.contact, false);
  const dAfter = drop(0.65, 0.2, 0.6, 100);
  assert.equal(dAfter.contact, true);
  assert.ok(LAG.near < LAG.mid && LAG.mid < LAG.far);
});

test('2.5D camera, plane projection, followCamera, and handoffCamera work consistently', () => {
  const viewport = { width: 1280, height: 720 };
  const cam = makeCamera({ position: [0, 0, -1000], target: [0, 0, 0], viewport, focalLength: 1000 });
  const proj = projectPlane({ center: [0, 0, 0], width: 400, height: 200 }, cam);
  assert.equal(proj.projectable, true);
  assert.ok(proj.cssTransform?.startsWith('matrix3d('));
  assert.ok(proj.bounds);
  assert.ok(Math.abs(proj.bounds!.right - proj.bounds!.left - 400) < 1e-3);

  const followed = followCamera({ subject: [100, 50, 0], screenAnchor: [640, 360], distance: 900, orientation: cam });
  assert.ok(Math.abs(followed.position[0] - 100) < 1e-6);

  const move = createCameraMove({
    positionPath: cubicPath([[0, 0, -1000], [10, 0, -950], [20, 0, -900], [30, 0, -850]]),
    targetPath: cubicPath([[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]),
    start: 0,
    end: 2,
    viewport,
    focalLength: 1000,
  });
  const handoff = handoffCamera({ follow: () => cam, destination: move, start: 0.5, end: 1.5 });
  assert.equal(handoff(0).position[0], 0);
  assert.ok(Math.abs(handoff(2).position[0] - 30) < 1e-6);
});
