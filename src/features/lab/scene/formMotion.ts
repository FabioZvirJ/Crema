/**
 * Choreography of "da matéria-prima ao gelato": the real ingredient (pistachio, cacao,
 * cherry…) falls in a slow spiral, gathers above the stack and *becomes* the ball, which then
 * settles onto what is under it. No tool touches the gelato.
 *
 * Pure functions of time, no three.js, so every path can be unit-tested.
 *
 * Coordinates are relative to the ball's resting position. Gelato is stiff and sticky, so
 * nothing here bounces: the ball sinks in and flattens a hair, it never rebounds.
 */

import { clamp01, smoothstep } from './math';
import { BALL_CENTER } from './geometry';

export const REST_SQUASH = -0.03;
export const PRESS_SQUASH = -0.1;
/** Height of the ball above its resting spot while it is still forming. */
export const HOVER_Y = 0.85;

/** The swarm is on its way for this long; the ball starts to exist halfway through. */
export const T_GATHER = 1.7;
export const T_FORM_START = 0.9;
export const T_FORM_END = 1.95;
export const T_DESCEND_START = 1.75;
export const T_TOUCH = 2.5;
export const T_RELEASE = 2.75;
export const FORM_TOTAL = 2.95;

export const MELT_TOTAL = 1.05;

export interface BallPose {
  /** Ball height above its resting spot. */
  readonly ballY: number;
  /** Uniform scale: 0 while the ingredients are still falling, 1 once formed. */
  readonly scale: number;
  readonly squashTarget: number;
  /** The ball is pressed against the stack. */
  readonly pressed: boolean;
  /** The ball has settled: toppings may land. */
  readonly released: boolean;
}

export const easeInCubic = (t: number) => t * t * t;
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOutCubic = (t: number) =>
  t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

/** The ball being born from the swarm and lowered onto the stack. */
export function formPose(t: number): BallPose {
  const grow = clamp01((t - T_FORM_START) / (T_FORM_END - T_FORM_START));
  const descend = clamp01((t - T_DESCEND_START) / (T_TOUCH - T_DESCEND_START));
  const pressed = t >= T_TOUCH;
  const released = t >= T_RELEASE;
  return {
    ballY: HOVER_Y * (1 - easeInOutCubic(descend)),
    // a touch of ease-in so the first frames are a soft mote, not a pop
    scale: grow <= 0 ? 0 : 0.04 + 0.96 * easeOutCubic(grow),
    squashTarget: pressed && !released ? PRESS_SQUASH : REST_SQUASH,
    pressed,
    released,
  };
}

/** A ball leaving the stack: it slumps, flattens and melts away where it sits. */
export function meltPose(t: number): BallPose {
  const p = clamp01(t / MELT_TOTAL);
  return {
    ballY: -0.18 * easeInOutCubic(p),
    scale: 1 - easeInCubic(smoothstep(0.1, 1, p)),
    squashTarget: REST_SQUASH - 0.3 * easeOutCubic(p),
    pressed: false,
    released: true,
  };
}

/** Deterministic pseudo-random in [0, 1) from an integer seed. */
export function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export interface SwarmPiece {
  /** Seconds before this piece starts to fall. */
  readonly delay: number;
  /** Seconds it takes to arrive. */
  readonly duration: number;
  readonly angle0: number;
  readonly turns: number;
  readonly radius0: number;
  readonly height0: number;
  /** Landing point on (just inside) the ball's surface, in ball-local space. */
  readonly end: readonly [number, number, number];
  readonly size: number;
  readonly spin: readonly [number, number, number];
  /** Index into the flavour's ingredient palette. */
  readonly tone: number;
}

/** Layout of the swarm: where each piece starts, how it spirals and where it ends. */
export function buildSwarm(count: number, seed: number, tones: number): ReadonlyArray<SwarmPiece> {
  const pieces: SwarmPiece[] = [];
  for (let i = 0; i < count; i += 1) {
    const r = (k: number) => hash01(seed * 31 + i * 7 + k);
    // spread the landing points over the upper dome of the ball
    const theta = r(1) * Math.PI * 2;
    const phi = Math.acos(1 - r(2) * 0.92);
    // just under the surface of the ball, so each piece sinks into it as it lands
    const R = 0.86;
    pieces.push({
      delay: r(3) * (T_GATHER - 0.9) * 0.9,
      duration: 0.9 + r(4) * 0.25,
      angle0: r(5) * Math.PI * 2,
      turns: 0.8 + r(6) * 0.7,
      radius0: 1.9 + r(7) * 1.4,
      height0: 1.45 + r(8) * 1.4,
      end: [
        R * Math.sin(phi) * Math.sin(theta),
        BALL_CENTER + R * Math.cos(phi),
        R * Math.sin(phi) * Math.cos(theta),
      ],
      size: 0.06 + r(9) * 0.075,
      spin: [(r(10) - 0.5) * 9, (r(11) - 0.5) * 9, (r(12) - 0.5) * 9],
      tone: Math.floor(r(13) * Math.max(1, tones)),
    });
  }
  return pieces;
}

export interface SwarmSample {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** 0 while hidden, 1 in flight, shrinking back to 0 as the piece melts into the ball. */
  readonly scale: number;
  readonly progress: number;
}

/**
 * Position of one piece at time `t` of the form timeline. `centerY` is the height of the ball
 * centre above its resting spot, so the swarm follows the ball while it is lowered.
 */
export function sampleSwarm(
  piece: SwarmPiece,
  t: number,
  centerY: number,
  ballScale = 1
): SwarmSample {
  const q = clamp01((t - piece.delay) / piece.duration);
  if (q <= 0) return { x: 0, y: 0, z: 0, scale: 0, progress: 0 };
  const e = easeInOutCubic(q);
  const angle = piece.angle0 + piece.turns * Math.PI * 2 * e;
  // the landing point rides on the surface of the ball *as it is right now* (it is still growing)
  const endX = piece.end[0] * ballScale;
  const endY = piece.end[1] * ballScale;
  const endZ = piece.end[2] * ballScale;
  const radius = piece.radius0 * (1 - e) + Math.hypot(endX, endZ) * e;
  const fall = easeInCubic(q * 0.6 + 0.4 * q * q);
  // orbit around the axis while far, ride straight into the landing point at the end
  const lock = smoothstep(0.55, 1, q);
  const orbitX = radius * Math.sin(angle);
  const orbitZ = radius * Math.cos(angle);
  return {
    x: orbitX * (1 - lock) + endX * lock,
    y: centerY + piece.height0 * (1 - fall) + endY * fall,
    z: orbitZ * (1 - lock) + endZ * lock,
    // fades in over the first moments, sinks into the gelato at the very end
    scale: smoothstep(0, 0.12, q) * (1 - smoothstep(0.86, 1, q)),
    progress: q,
  };
}
