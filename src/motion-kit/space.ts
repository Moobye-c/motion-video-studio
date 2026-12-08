export type Vec3 = [number, number, number];
export type Vec2 = [number, number];

export interface Viewport {
  width: number;
  height: number;
}

export interface Camera3D {
  position: Vec3;
  target: Vec3;
  forward: Vec3;
  right: Vec3;
  down: Vec3;
  viewport: Viewport;
  focalLength: number;
  near: number;
  roll: number;
}

export interface PlaneSpec {
  center: Vec3;
  width: number;
  height: number;
  rotation?: Vec3;
}

const EPS = 1e-10;
export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec3, n: number): Vec3 => [a[0] * n, a[1] * n, a[2] * n];
export const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

function finite(value: number, name: string): number {
  if (!Number.isFinite(value)) throw new TypeError(`${name} must be finite`);
  return value;
}

function positive(value: number, name: string): number {
  finite(value, name);
  if (value <= 0) throw new RangeError(`${name} must be positive`);
  return value;
}

export function vector(value: number[], name = 'point'): Vec3 {
  if (!Array.isArray(value) || value.length !== 3 || !value.every(Number.isFinite)) {
    throw new TypeError(`${name} must contain three finite coordinates`);
  }
  return [value[0], value[1], value[2]];
}

export function unit(v: Vec3, name: string): Vec3 {
  const length = Math.hypot(...v);
  if (length < EPS) throw new RangeError(`${name} has no direction`);
  return mul(v, 1 / length);
}

export function makeCamera({
  position,
  target,
  viewport,
  focalLength,
  near = 1,
  roll = 0,
}: {
  position: Vec3;
  target: Vec3;
  viewport: Viewport;
  focalLength: number;
  near?: number;
  roll?: number;
}): Camera3D {
  const pos = vector(position, 'position');
  const aim = vector(target, 'target');
  const forward = unit(sub(aim, pos), 'camera target');
  const reference: Vec3 = Math.abs(forward[1]) > 0.999 ? [0, 0, 1] : [0, 1, 0];
  const unrolledRight = unit(cross(reference, forward), 'camera right');
  const unrolledDown = cross(forward, unrolledRight);
  const angle = (finite(roll, 'roll') * Math.PI) / 180;
  const right = add(mul(unrolledRight, Math.cos(angle)), mul(unrolledDown, Math.sin(angle)));
  const down = add(mul(unrolledRight, -Math.sin(angle)), mul(unrolledDown, Math.cos(angle)));
  return {
    position: pos,
    target: aim,
    forward,
    right,
    down,
    viewport: {
      width: positive(viewport.width, 'viewport.width'),
      height: positive(viewport.height, 'viewport.height'),
    },
    focalLength: positive(focalLength, 'focalLength'),
    near: positive(near, 'near'),
    roll,
  };
}

export function toCamera(point: Vec3, camera: Camera3D): Vec3 {
  const relative = sub(vector(point), camera.position);
  return [dot(relative, camera.right), dot(relative, camera.down), dot(relative, camera.forward)];
}

export function projectPoint(point: Vec3, camera: Camera3D) {
  const [x, y, depth] = toCamera(point, camera);
  const reason = depth <= 0 ? 'behind-camera' : depth < camera.near ? 'near-clipped' : null;
  if (reason) return { x: null, y: null, depth, projectable: false, inViewport: false, reason };
  const sx = camera.viewport.width / 2 + (camera.focalLength * x) / depth;
  const sy = camera.viewport.height / 2 + (camera.focalLength * y) / depth;
  return {
    x: sx,
    y: sy,
    depth,
    projectable: true,
    inViewport: sx >= 0 && sx <= camera.viewport.width && sy >= 0 && sy <= camera.viewport.height,
    reason: null,
  };
}

export function unprojectPoint(screenPoint: Vec2, depth: number, camera: Camera3D): Vec3 {
  positive(depth, 'depth');
  return add(
    camera.position,
    add(
      mul(camera.forward, depth),
      add(
        mul(camera.right, ((screenPoint[0] - camera.viewport.width / 2) * depth) / camera.focalLength),
        mul(camera.down, ((screenPoint[1] - camera.viewport.height / 2) * depth) / camera.focalLength),
      ),
    ),
  );
}

function planeBasis(plane: PlaneSpec) {
  const center = vector(plane.center, 'plane.center');
  positive(plane.width, 'plane.width');
  positive(plane.height, 'plane.height');
  const [rx, ry, rz] = vector(plane.rotation || [0, 0, 0], 'plane.rotation').map((v) => (v * Math.PI) / 180);
  const [sx, cx, sy, cy, sz, cz] = [Math.sin(rx), Math.cos(rx), Math.sin(ry), Math.cos(ry), Math.sin(rz), Math.cos(rz)];
  const u: Vec3 = [cz * cy, sz * cy, -sy];
  const v: Vec3 = [cz * sy * sx - sz * cx, sz * sy * sx + cz * cx, cy * sx];
  return { center, u, v };
}

export function planePoint(plane: PlaneSpec, x: number, y: number): Vec3 {
  const { center, u, v } = planeBasis(plane);
  return add(center, add(mul(u, x - plane.width / 2), mul(v, y - plane.height / 2)));
}

export function planeCorners(plane: PlaneSpec): Vec3[] {
  return [
    [0, 0],
    [plane.width, 0],
    [plane.width, plane.height],
    [0, plane.height],
  ].map(([x, y]) => planePoint(plane, x, y));
}

export function projectPlane(plane: PlaneSpec, camera: Camera3D) {
  const worldPoints = planeCorners(plane);
  const points = worldPoints.map((p) => projectPoint(p, camera));
  const center = projectPoint(plane.center, camera);
  const depths = points.map((p) => p.depth);
  const depthRange: Vec2 = [Math.min(...depths), Math.max(...depths)];
  if (points.some((p) => !p.projectable)) {
    const status = depths.every((d) => d <= 0) ? 'behind-camera' : 'near-clipped';
    return {
      status,
      projectable: false,
      cssTransform: null as string | null,
      matrix: null as number[] | null,
      points,
      center,
      worldPoints,
      depthRange,
      bounds: null,
    };
  }
  const { u, v } = planeBasis(plane);
  const q0 = toCamera(worldPoints[0], camera);
  const dx: Vec3 = [dot(u, camera.right), dot(u, camera.down), dot(u, camera.forward)];
  const dy: Vec3 = [dot(v, camera.right), dot(v, camera.down), dot(v, camera.forward)];
  const [cx, cy, f, d] = [camera.viewport.width / 2, camera.viewport.height / 2, camera.focalLength, q0[2]];
  const matrix = [
    (f * dx[0] + cx * dx[2]) / d,
    (f * dx[1] + cy * dx[2]) / d,
    0,
    dx[2] / d,
    (f * dy[0] + cx * dy[2]) / d,
    (f * dy[1] + cy * dy[2]) / d,
    0,
    dy[2] / d,
    0,
    0,
    1,
    0,
    (f * q0[0] + cx * q0[2]) / d,
    (f * q0[1] + cy * q0[2]) / d,
    0,
    1,
  ];
  const xs = points.map((p) => p.x as number);
  const ys = points.map((p) => p.y as number);
  return {
    status: 'projected' as const,
    projectable: true,
    cssTransform: `matrix3d(${matrix.join(',')})`,
    matrix,
    points,
    center,
    worldPoints,
    depthRange,
    bounds: {
      left: Math.min(...xs),
      top: Math.min(...ys),
      right: Math.max(...xs),
      bottom: Math.max(...ys),
    },
  };
}
