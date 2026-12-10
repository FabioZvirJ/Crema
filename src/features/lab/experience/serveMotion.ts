/**
 * Choreography of the gelatiere behind the vitrine: walk to a tub, dip the spade, drag it across
 * the gelato until a ball rolls up, walk back to the counter and set the ball on the cone. Then,
 * once every ball is on, present the gelato.
 *
 * Pure functions of time (no three.js), so the whole performance can be unit-tested and the
 * scene can jump to any moment (for reduced motion, a "skip" button or a screenshot).
 */

import { clamp01, smoothstep } from '../scene/math';

/** Seconds spent in each step of one scoop, in order — snappy and tactile. */
export const SERVE_STEPS = Object.freeze({
  walk: 0.48,
  dip: 0.26,
  sweep: 0.36,
  lift: 0.26,
  back: 0.48,
  place: 0.32,
});

export type ServeStep = keyof typeof SERVE_STEPS;
const ORDER: ReadonlyArray<ServeStep> = ['walk', 'dip', 'sweep', 'lift', 'back', 'place'];

export const SCOOP_DURATION = ORDER.reduce((sum, step) => sum + SERVE_STEPS[step], 0);
export const PRESENT_DURATION = 0.85;

export function serveDuration(scoops: number): number {
  return Math.max(0, scoops) * SCOOP_DURATION + PRESENT_DURATION;
}

export type ServePhase = ServeStep | 'idle' | 'present' | 'done';

export interface ServePose {
  readonly phase: ServePhase;
  /** Which ball is being made (0-based); equals `placed` between balls. */
  readonly scoop: number;
  /** Where the gelatiere stands along the counter. */
  readonly x: number;
  /** 0 upright … 1 leaning over the tubs. */
  readonly lean: number;
  /** 0 arm at rest … 1 spade down in the tub. */
  readonly reach: number;
  /** Progress of the drag across the tub, 0…1. */
  readonly sweep: number;
  /** Size of the ball riding on the spade, 0…1. */
  readonly ball: number;
  /** Progress of the ball sliding off the spade onto the stack, 0…1. */
  readonly placing: number;
  /** Balls already sitting on the cone. */
  readonly placed: number;
  /** Gentle up-and-down of the steps while walking (never a bounce). */
  readonly bob: number;
  /** 0…1 while showing the finished gelato to the guest. */
  readonly present: number;
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** Walking eases gently: a sine curve never rushes, even across the whole counter. */
const easeWalk = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));

/** A soft step cycle: two small rises per second of walking, smooth at both ends. */
function stepBob(u: number, duration: number): number {
  const steps = Math.max(1, Math.round(duration * 2.6));
  const s = Math.sin(Math.PI * steps * clamp01(u / duration));
  return 0.045 * s * s;
}

/**
 * Pose of the gelatiere at time `t` of a serve of `tubXs.length` balls. `tubXs[i]` is where the
 * tub of ball `i` sits along the counter, `stationX` where the cone stands.
 */
export function servePose(t: number, tubXs: ReadonlyArray<number>, stationX: number): ServePose {
  const n = tubXs.length;
  const rest: ServePose = {
    phase: 'idle',
    scoop: 0,
    x: stationX,
    lean: 0,
    reach: 0,
    sweep: 0,
    ball: 0,
    placing: 0,
    placed: 0,
    bob: 0,
    present: 0,
  };
  if (t <= 0 || n === 0) return t > 0 && n === 0 ? { ...rest, phase: 'done' } : rest;

  const scoopsEnd = n * SCOOP_DURATION;
  if (t >= scoopsEnd) {
    const p = clamp01((t - scoopsEnd) / PRESENT_DURATION);
    return {
      ...rest,
      phase: p >= 1 ? 'done' : 'present',
      scoop: n,
      placed: n,
      // a little lift of the arm and back, like showing the cone across the counter
      present: smoothstep(0, 0.35, p) * (1 - smoothstep(0.75, 1, p)),
      lean: 0.15 * smoothstep(0, 0.35, p) * (1 - smoothstep(0.75, 1, p)),
    };
  }

  const scoop = Math.min(n - 1, Math.floor(t / SCOOP_DURATION));
  const tubX = tubXs[scoop] ?? stationX;
  let u = t - scoop * SCOOP_DURATION;
  let step: ServeStep = 'walk';
  for (const s of ORDER) {
    step = s;
    if (u < SERVE_STEPS[s]) break;
    u -= SERVE_STEPS[s];
  }
  const q = clamp01(u / SERVE_STEPS[step]);
  const base = { ...rest, phase: step as ServePhase, scoop, placed: scoop };

  switch (step) {
    case 'walk':
      return { ...base, x: lerp(stationX, tubX, easeWalk(q)), bob: stepBob(u, SERVE_STEPS.walk) };
    case 'dip':
      return { ...base, x: tubX, lean: easeInOut(q), reach: easeInOut(q) };
    case 'sweep':
      return { ...base, x: tubX, lean: 1, reach: 1, sweep: easeInOut(q), ball: smoothstep(0.1, 0.9, q) };
    case 'lift':
      return {
        ...base,
        x: tubX,
        lean: lerp(1, 0.25, easeInOut(q)),
        reach: lerp(1, 0.2, easeInOut(q)),
        sweep: 1,
        ball: 1,
      };
    case 'back':
      return {
        ...base,
        x: lerp(tubX, stationX, easeWalk(q)),
        lean: 0.25,
        reach: 0.2,
        ball: 1,
        bob: stepBob(u, SERVE_STEPS.back),
      };
    case 'place': {
      const placing = smoothstep(0.2, 0.85, q);
      return {
        ...base,
        x: stationX,
        // reach over the cone, then settle back to rest for the next walk
        lean: (0.25 + 0.25 * Math.sin(Math.PI * q)) * (1 - smoothstep(0.7, 1, q)),
        reach: (0.2 + 0.35 * Math.sin(Math.PI * q)) * (1 - smoothstep(0.7, 1, q)),
        ball: placing >= 1 ? 0 : 1,
        placing,
        placed: placing >= 1 ? scoop + 1 : scoop,
      };
    }
  }
}
