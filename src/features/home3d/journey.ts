/**
 * "A casa em miniatura": the camera's walk through the Batel house, as a pure function of the
 * scroll progress `p` (0…1). Nothing here knows three.js, so it can be unit-tested and the scene
 * can jump to any moment (reduced motion, a screenshot, the back button).
 *
 * World units: the facade is on the plane z = 0 facing +z, the door is at x = 0, the street is
 * at z > 0 and the room goes back to negative z. The gelatiere stands behind the counter.
 */

export type Vec3 = readonly [number, number, number];

export interface Shot {
  readonly p: number;
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
}

/** Where the house is, so the scene and the journey agree. */
export const COUNTER_Z = -5.6;

/**
 * Key frames. Between two of them the camera glides on a monotone curve: it never overshoots,
 * never bounces, and it is slowest exactly at the first and the last frame.
 */
export const SHOTS: ReadonlyArray<Shot> = Object.freeze([
  // the whole house, a little from above and to the side: a model on a table
  { p: 0, position: [7, 7.4, 26.5], target: [0.8, 2.6, 0], fov: 26 },
  // walking up the street
  { p: 0.22, position: [2.4, 3.7, 11], target: [0, 2.5, -0.5], fov: 31 },
  // in front of the door
  { p: 0.38, position: [0.3, 2.5, 5.2], target: [0, 2.2, -3], fov: 37 },
  // through the arch
  { p: 0.5, position: [0, 2.5, 1.7], target: [0, 2.1, -5], fov: 40 },
  // inside the doorway: the whole vitrine
  { p: 0.64, position: [0, 3.1, -0.1], target: [0, 2.15, -5.6], fov: 36 },
  // closer to the ledge
  { p: 0.82, position: [-0.55, 3.3, -0.6], target: [-0.5, 2.8, -6], fov: 34 },
  // the gelatiere and the cone
  { p: 1, position: [-0.45, 3.35, -1.0], target: [-0.45, 3.0, -6.1], fov: 34 },
]);

export interface CameraState {
  readonly position: Vec3;
  readonly target: Vec3;
  readonly fov: number;
}

/**
 * Monotone cubic interpolation (Fritsch–Carlson) with zero slope at both ends: smooth velocity,
 * and never outside the range of the two key frames it sits between.
 */
export function monotoneCubic(xs: ReadonlyArray<number>, ys: ReadonlyArray<number>): (x: number) => number {
  const n = xs.length;
  const h: number[] = [];
  const d: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    h.push(xs[i + 1]! - xs[i]!);
    d.push((ys[i + 1]! - ys[i]!) / h[i]!);
  }
  const m: number[] = new Array<number>(n).fill(0);
  for (let i = 1; i < n - 1; i += 1) {
    if (d[i - 1]! * d[i]! <= 0) {
      m[i] = 0;
    } else {
      const w1 = 2 * h[i]! + h[i - 1]!;
      const w2 = h[i]! + 2 * h[i - 1]!;
      m[i] = (w1 + w2) / (w1 / d[i - 1]! + w2 / d[i]!);
    }
  }
  return (x: number) => {
    if (x <= xs[0]!) return ys[0]!;
    if (x >= xs[n - 1]!) return ys[n - 1]!;
    let i = 0;
    while (x > xs[i + 1]!) i += 1;
    const t = (x - xs[i]!) / h[i]!;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i]! +
      (t3 - 2 * t2 + t) * h[i]! * m[i]! +
      (-2 * t3 + 3 * t2) * ys[i + 1]! +
      (t3 - t2) * h[i]! * m[i + 1]!
    );
  };
}

const ps = SHOTS.map((s) => s.p);
const channel = (pick: (s: Shot) => number) => monotoneCubic(ps, SHOTS.map(pick));
const curves = {
  px: channel((s) => s.position[0]),
  py: channel((s) => s.position[1]),
  pz: channel((s) => s.position[2]),
  tx: channel((s) => s.target[0]),
  ty: channel((s) => s.target[1]),
  tz: channel((s) => s.target[2]),
  fov: channel((s) => s.fov),
};

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function cameraAt(progress: number): CameraState {
  const p = clamp01(progress);
  return {
    position: [curves.px(p), curves.py(p), curves.pz(p)],
    target: [curves.tx(p), curves.ty(p), curves.tz(p)],
    fov: curves.fov(p),
  };
}

const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The pendant lamps come on one after the other as the camera crosses the door. */
export function lampGlowAt(progress: number, index: number): number {
  const start = 0.44 + index * 0.045;
  return smooth(start, start + 0.07, progress);
}

/**
 * The pinned hero has two parts: the walk (the camera, from the street to the counter) and then the
 * serve (the gelatiere makes a cone while the camera holds). Both follow the scroll, so the section
 * never lets go before the cone is done; the serve gets a long stretch of its own so it never rushes
 * (BatelScene also caps its pace), and a short hold at the very end shows the finished cone.
 */
export const WALK_SHARE = 0.55;
export const SERVE_SHARE = 0.4;

export function splitProgress(section: number): { readonly walk: number; readonly serve: number } {
  const s = Math.min(1, Math.max(0, section));
  return {
    walk: Math.min(1, s / WALK_SHARE),
    serve: Math.min(1, Math.max(0, (s - WALK_SHARE) / SERVE_SHARE)),
  };
}

/** The four beats of text laid over the scene, each fading in and out by progress. */
export const BEATS = Object.freeze([
  { id: 'title', from: 0, fadeIn: 0.0, hold: 0.08, fadeOut: 0.17 },
  { id: 'escola', from: 0.28, fadeIn: 0.33, hold: 0.45, fadeOut: 0.5 },
  { id: 'vitrine', from: 0.56, fadeIn: 0.6, hold: 0.74, fadeOut: 0.79 },
  { id: 'entrar', from: 0.84, fadeIn: 0.89, hold: 1.1, fadeOut: 1.2 },
] as const);

export type BeatId = (typeof BEATS)[number]['id'];

export function beatOpacity(progress: number, id: BeatId): number {
  const b = BEATS.find((beat) => beat.id === id)!;
  const rise = b.fadeIn <= b.from ? 1 : smooth(b.from, b.fadeIn, progress);
  const fall = 1 - smooth(b.hold, b.fadeOut, progress);
  return Math.min(rise, fall);
}
