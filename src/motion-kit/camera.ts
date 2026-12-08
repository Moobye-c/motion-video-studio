import { add, makeCamera, mul, projectPoint, sub, vector, type Camera3D, type Vec2, type Vec3, type Viewport } from './space.js';
import { clamp01, createScreenArcMap, createTiming, smootherstep, type ScreenArcSampleRow } from './timing.js';

const mix = (a: Vec3, b: Vec3, u: number): Vec3 => add(mul(a, 1 - u), mul(b, u));

export function cubicPath(controlPoints: Vec3[]): (u: number) => Vec3 {
  if (!Array.isArray(controlPoints) || controlPoints.length !== 4) {
    throw new TypeError('cubicPath needs four XYZ control points');
  }
  const p = controlPoints.map((v) => vector(v));
  return (value: number) => {
    const u = clamp01(value);
    const q = 1 - u;
    return [
      q ** 3 * p[0][0] + 3 * q ** 2 * u * p[1][0] + 3 * q * u ** 2 * p[2][0] + u ** 3 * p[3][0],
      q ** 3 * p[0][1] + 3 * q ** 2 * u * p[1][1] + 3 * q * u ** 2 * p[2][1] + u ** 3 * p[3][1],
      q ** 3 * p[0][2] + 3 * q ** 2 * u * p[1][2] + 3 * q * u ** 2 * p[2][2] + u ** 3 * p[3][2],
    ];
  };
}

export function splinePath(points: Vec3[], { tension = 0 } = {}): (u: number) => Vec3 {
  if (!Array.isArray(points) || points.length < 2) {
    throw new TypeError('splinePath needs at least two XYZ waypoints');
  }
  const p = points.map((v) => vector(v));
  const tangents = p.map((_, i) =>
    mul(
      sub(p[Math.min(p.length - 1, i + 1)], p[Math.max(0, i - 1)]),
      (1 - tension) * (i === 0 || i === p.length - 1 ? 1 : 0.5),
    ),
  );
  return (value: number) => {
    const u = clamp01(value) * (p.length - 1);
    const i = Math.min(p.length - 2, Math.floor(u));
    const s = u - i;
    return [0, 1, 2].map(
      (j) =>
        (2 * s ** 3 - 3 * s ** 2 + 1) * p[i][j] +
        (s ** 3 - 2 * s ** 2 + s) * tangents[i][j] +
        (-2 * s ** 3 + 3 * s ** 2) * p[i + 1][j] +
        (s ** 3 - s ** 2) * tangents[i + 1][j],
    ) as Vec3;
  };
}

export function createCameraMove({
  positionPath,
  targetPath,
  start,
  end,
  timing,
  viewport,
  focalLength,
  near = 1,
  roll = 0,
  referencePoints,
  arcSteps = 256,
}: {
  positionPath: (u: number) => Vec3;
  targetPath: (u: number) => Vec3;
  start: number;
  end: number;
  timing?: (t: number) => number;
  viewport: Viewport;
  focalLength: number | ((u: number) => number);
  near?: number;
  roll?: number | ((u: number) => number);
  referencePoints?: { id: string; point: Vec3; weight?: number }[] | ((u: number) => { id: string; point: Vec3; weight?: number }[]);
  arcSteps?: number;
}) {
  const timeAt = timing || createTiming({ start, end });
  const geometryAt = (u: number) =>
    makeCamera({
      position: positionPath(u),
      target: targetPath(u),
      viewport,
      focalLength: typeof focalLength === 'function' ? focalLength(u) : focalLength,
      near,
      roll: typeof roll === 'function' ? roll(u) : roll,
    });
  const arc = referencePoints
    ? createScreenArcMap({
        steps: arcSteps,
        sample: (u): ScreenArcSampleRow[] => {
          const camera = geometryAt(u);
          const rows = typeof referencePoints === 'function' ? referencePoints(u) : referencePoints;
          return rows.map((row) => ({ ...projectPoint(row.point, camera), id: row.id, weight: row.weight }));
        },
      })
    : null;
  const at = (time: number): Camera3D => {
    const timed = timeAt(time);
    return geometryAt(arc ? arc.at(timed) : timed);
  };
  at.geometryAt = geometryAt;
  at.arc = arc;
  return at;
}

export function followCamera({
  subject,
  screenAnchor,
  distance,
  orientation,
  viewport,
  focalLength,
}: {
  subject: Vec3;
  screenAnchor: Vec2;
  distance: number;
  orientation: Camera3D;
  viewport?: Viewport;
  focalLength?: number;
}): Camera3D {
  const subjectPoint = vector(subject, 'subject');
  const dimensions = viewport || orientation.viewport;
  const f = focalLength === undefined ? orientation.focalLength : focalLength;
  const offset = add(
    mul(orientation.forward, distance),
    add(
      mul(orientation.right, ((screenAnchor[0] - dimensions.width / 2) * distance) / f),
      mul(orientation.down, ((screenAnchor[1] - dimensions.height / 2) * distance) / f),
    ),
  );
  const position = sub(subjectPoint, offset);
  return {
    ...orientation,
    position,
    target: add(position, mul(orientation.forward, distance)),
    right: orientation.right.slice() as Vec3,
    down: orientation.down.slice() as Vec3,
    forward: orientation.forward.slice() as Vec3,
    viewport: { ...dimensions },
    focalLength: f,
  };
}

export function blendCameras(a: Camera3D, b: Camera3D, value: number): Camera3D {
  const u = clamp01(value);
  if (u === 0) return a;
  if (u === 1) return b;
  return makeCamera({
    position: mix(a.position, b.position, u),
    target: mix(a.target, b.target, u),
    viewport: a.viewport,
    focalLength: Math.exp(Math.log(a.focalLength) * (1 - u) + Math.log(b.focalLength) * u),
    near: a.near * (1 - u) + b.near * u,
    roll: a.roll * (1 - u) + b.roll * u,
  });
}

export function handoffCamera({
  follow,
  destination,
  start,
  end,
  timing,
}: {
  follow: (t: number) => Camera3D;
  destination: Camera3D | ((t: number) => Camera3D);
  start: number;
  end: number;
  timing?: (t: number) => number;
}) {
  const to = typeof destination === 'function' ? destination : () => destination;
  const at = timing || ((time: number) => smootherstep((time - start) / (end - start)));
  return (time: number): Camera3D => {
    if (time <= start) return follow(time);
    if (time >= end) return to(time);
    return blendCameras(follow(time), to(time), at(time));
  };
}
