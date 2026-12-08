import { clamp01, cubicBezier } from './timing.js';

export const window01 = (t: number, start: number, end: number): number =>
  clamp01((t - start) / Math.max(1e-6, end - start));

export const ease = {
  camera: cubicBezier(0.3, 0, 0.25, 1),
  push: cubicBezier(0.35, 0.1, 0.25, 1),
  reveal: cubicBezier(0.16, 1, 0.3, 1),
  travel: cubicBezier(0.22, 0.72, 0.22, 1),
  process: (p: number): number => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
  leave: cubicBezier(0.5, 0, 0.75, 0.4),
  fall: (p: number): number => p * p,
};

export const LAG = {
  near: 3 / 60,
  mid: 5 / 60,
  far: 7 / 60,
} as const;

export const seg = (t: number, start: number, end: number, e: (p: number) => number = ease.process): number =>
  e(window01(t, start, end));

export const bump = (t: number, start: number, dur: number): number => {
  const u = (t - start) / Math.max(1e-6, dur);
  return u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0;
};

export function dampedStep(dt: number, { zeta = 0.55, omega = 9.5 } = {}): number {
  if (dt <= 0) return 0;
  const wd = omega * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * omega * dt) * (Math.cos(wd * dt) + ((zeta * omega) / wd) * Math.sin(wd * dt));
}

export function sway(dt: number, { hz = 1.4, decay = 3.2, span = 1.4 } = {}): number {
  return dt > 0 && dt < span ? Math.sin(dt * 2 * Math.PI * hz) * Math.exp(-dt * decay) : 0;
}

export function press(dt: number, { rise = 0.05, tau = 0.11, span = 0.5 } = {}): number {
  return dt > 0 && dt < span ? Math.sin((Math.min(1, dt / rise) * Math.PI) / 2) * Math.exp(-dt / tau) : 0;
}

export function shake(dt: number, { hz = 9, decay = 11, span = 0.34 } = {}): number {
  return dt > 0 && dt < span ? Math.sin(dt * 2 * Math.PI * hz) * Math.exp(-dt * decay) : 0;
}

export function respond<T extends { t: number }>(
  t: number,
  events: T[],
  fn: (dt: number, event: T) => number,
  { lag = LAG.near } = {},
): number {
  let sum = 0;
  for (const e of events) {
    const dt = t - e.t - lag;
    if (dt > 0) sum += fn(dt, e);
  }
  return sum;
}

export function actionEnvelope(
  t: number,
  start: number,
  { anticipation = 0.14, release = 0.16, squash = 0.07, stretch = 0.05, settle = 0.02 } = {},
): number {
  const ant = seg(t, start - anticipation, start) * (1 - seg(t, start, start + 0.06));
  return squash * ant - stretch * bump(t, start, release) + settle * bump(t, start + release, release);
}

export function drop(t: number, t0: number, t1: number, height: number) {
  if (t < t0) return { y: -height, squash: 0, contact: false, follower: 0 };
  if (t < t1) {
    const u = (t - t0) / Math.max(1e-6, t1 - t0);
    return { y: -height * (1 - u * u), squash: -0.05 * u * u, contact: false, follower: 0 };
  }
  const dt = t - t1;
  let squash = 0;
  if (dt < 0.05) squash = 0.09 * (dt / 0.05);
  else if (dt < 0.15) squash = 0.09 + (-0.025 - 0.09) * ((dt - 0.05) / 0.1);
  else if (dt < 0.32) squash = -0.025 * (1 - (dt - 0.15) / 0.17);
  const lag = dt - LAG.near;
  const follower = lag > 0 && lag < 0.34 ? Math.sin((Math.PI * lag) / 0.17) * Math.exp(-lag / 0.16) : 0;
  return { y: 0, squash, contact: true, follower };
}

export interface BeatInput {
  id: string;
  at: number;
  dur: number;
}

export interface ActionWindow {
  id: string;
  start: number;
  end: number;
}

export interface GapWindow {
  start: number;
  end: number;
  duration: number;
}

export function findGaps(
  windows: ActionWindow[],
  { minGap = 0.5, from = null, to = null }: { minGap?: number; from?: number | null; to?: number | null } = {},
): GapWindow[] {
  const sorted = [...windows].sort((a, b) => a.start - b.start);
  const gaps: GapWindow[] = [];
  let cursor = from ?? (sorted[0]?.start ?? 0);
  for (const w of sorted) {
    if (w.start - cursor >= minGap) gaps.push({ start: cursor, end: w.start, duration: w.start - cursor });
    cursor = Math.max(cursor, w.end);
  }
  if (to !== null && to - cursor >= minGap) gaps.push({ start: cursor, end: to, duration: to - cursor });
  return gaps;
}

export function chain(
  beats: BeatInput[],
  { overlap = 0.12, lead = 0.1, minGap = 0.5, duration = null }: { overlap?: number; lead?: number; minGap?: number; duration?: number | null } = {},
) {
  const windows: ActionWindow[] = [];
  for (const b of beats) {
    const start = Math.max(0, b.at - lead);
    const prev = windows[windows.length - 1];
    if (prev && start - prev.end > -overlap && start - prev.end < minGap) {
      prev.end = start + overlap;
    }
    windows.push({ id: b.id, start, end: start + b.dur });
  }
  return {
    windows,
    gaps: findGaps(windows, { minGap, from: 0, to: duration }),
  };
}

export const cameraTiming =
  (start: number, end: number, e: (p: number) => number = ease.camera) =>
  (t: number): number =>
    e(window01(t, start, end));

export { clamp01 };
