/**
 * "A casa em miniatura": the camera's walk through the Batel house, as a pure function of the
 * scroll progress `p` (0…1). Nothing here knows three.js, so it can be unit-tested and the scene
 * can jump to any moment (reduced motion, a screenshot, the back button).
 *
 * World units: the facade is on the plane z = 0 facing +z, the door is at x = 0, the street is
 * at z > 0 and the room goes back to negative z, to the counter and then the arch of the lab.
 *
 * Four acts in one continuous take: the pavement and the facade, the arch of the door, a lateral
 * travelling along the vitrine, and the invitation at the arch of the lab.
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
  // 01 the whole house, a little from above and to the side: a model on a table
  { p: 0, position: [7, 7.4, 26.5], target: [0.8, 2.6, 0], fov: 26 },
  // closer to the facade, from the side, where the relief of the panels reads
  { p: 0.2, position: [-3.4, 3.8, 12.6], target: [-1.2, 3.1, 0], fov: 30 },
  // 02 in front of the door, lined up on the vitrine inside
  // the approach swings across the arch, left to right, before lining up with the door
  { p: 0.275, position: [1.5, 3.2, 9.1], target: [0.2, 2.7, -1.2], fov: 33 },
  { p: 0.34, position: [0, 2.45, 5.6], target: [0, 2.2, -3.4], fov: 37 },
  // the threshold: the arch frames the vitrine, crossed quickly with a wider lens so the jambs
  // slide out of the picture instead of filling it
  { p: 0.42, position: [0, 2.4, 1.7], target: [0, 2.15, -5.6], fov: 42 },
  // just inside: the whole vitrine from the front, the salon behind it, as the Lab opens
  { p: 0.49, position: [0, 2.55, -0.4], target: [0, 2.15, -5.6], fov: 47 },
  // a slow push while the room settles
  { p: 0.53, position: [0, 2.7, -1.0], target: [0, 2.1, -5.6], fov: 45 },
  // 03 the travelling: from one end of the vitrine to the other, at the height of a guest, standing
  // back enough that a row of tubs reads whole, clear of the copy column
  { p: 0.61, position: [-1.6, 2.95, -1.1], target: [-1.7, 1.9, -5.6], fov: 40 },
  { p: 0.81, position: [1.6, 2.95, -1.1], target: [1.7, 1.9, -5.6], fov: 40 },
  // 04 back to the middle, looking up to the lit arch of the lab
  { p: 0.93, position: [0, 3.0, -0.7], target: [0, 2.2, -8.8], fov: 39 },
  { p: 1, position: [0, 3.0, -1.3], target: [0, 2.15, -8.8], fov: 39 },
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

export const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The pendant lamps come on one after the other as the camera crosses the door. */
export function lampGlowAt(progress: number, index: number): number {
  const start = 0.44 + index * 0.045;
  return smooth(start, start + 0.07, progress);
}

/** The title and one line of text per act, each fading in and out by progress. */
export const BEATS = Object.freeze([
  { id: 'title', from: 0, fadeIn: 0.0, hold: 0.06, fadeOut: 0.12 },
  { id: 'fachada', from: 0.12, fadeIn: 0.16, hold: 0.23, fadeOut: 0.28 },
  { id: 'escola', from: 0.3, fadeIn: 0.34, hold: 0.47, fadeOut: 0.52 },
  { id: 'vitrine', from: 0.58, fadeIn: 0.62, hold: 0.77, fadeOut: 0.82 },
  { id: 'entrar', from: 0.86, fadeIn: 0.91, hold: 1.1, fadeOut: 1.2 },
] as const);

export type BeatId = (typeof BEATS)[number]['id'];

/** Which of the four acts is on screen: 0 pavement, 1 arch, 2 vitrine, 3 invitation. */
export function actAt(progress: number): 0 | 1 | 2 | 3 {
  return progress < 0.29 ? 0 : progress < 0.55 ? 1 : progress < 0.84 ? 2 : 3;
}

export function beatOpacity(progress: number, id: BeatId): number {
  const b = BEATS.find((beat) => beat.id === id)!;
  const rise = b.fadeIn <= b.from ? 1 : smooth(b.from, b.fadeIn, progress);
  const fall = 1 - smooth(b.hold, b.fadeOut, progress);
  return Math.min(rise, fall);
}

/**
 * On wide screens the scroll runs a little past the walk: the last stretch is the finale, where the
 * framed vitrine opens to the whole screen and the invitation shrinks to a caption. The walk itself
 * takes this share of the scroll, so its pace is the same as before the finale was added.
 */
export const WALK_SHARE = 0.78;

/**
 * The walk takes its time at the start: the scroll turns into the walk on a gentle curve, so the
 * house, the facade and the door get more of it than the room (at a quarter of the scroll the
 * camera is about a fifth of the way in), and the first notch of the wheel eases into motion.
 */
export const WALK_EASE_IN = 1.25;

function paced(scrolled: number): number {
  return clamp01(scrolled) ** WALK_EASE_IN;
}

/** Splits the scroll into the walk (0…1) and the finale (0…1, starts once the walk has settled). */
export function splitScroll(scrolled: number, withFinale: boolean): { walk: number; finale: number } {
  if (!withFinale) return { walk: paced(scrolled), finale: 0 };
  return {
    walk: paced(scrolled / WALK_SHARE),
    // opens over 8% of the scroll, then holds the whole-screen vitrine for the last 12%
    finale: glide(WALK_SHARE + 0.01, WALK_SHARE + 0.11, scrolled),
  };
}

/**
 * Which side the copy takes, 0 (left) … 1 (right), on wide screens: the chapters alternate, 01 left,
 * 02 right, 03 left, 04 right, and the framed scene slides across to the other side between them
 * (each move happens while one line has left and the next has not yet come in).
 */
export function copySideAt(progress: number): number {
  // each move fits in the gap between two lines, so a line never lands on a moving frame
  return glide(0.255, 0.3, progress) - glide(0.51, 0.58, progress) + glide(0.8, 0.86, progress);
}

/** A gentler step than `smooth`: it starts and lands with no speed at all (quintic). */
function glide(a: number, b: number, x: number): number {
  const t = clamp01((x - a) / (b - a));
  return t * t * t * (t * (6 * t - 15) + 10);
}

