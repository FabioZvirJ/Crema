export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** Hermite smoothstep. Pass the edges reversed (edge0 > edge1) for a falling ramp. */
export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

/**
 * Frame-rate independent exponential smoothing: moves `current` towards `target`, `lambda` per
 * second (higher is snappier). The same result at 30 or 144 fps. `dt <= 0` snaps.
 */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  if (dt <= 0) return target;
  return target + (current - target) * Math.exp(-lambda * dt);
}

/** A value that moves like a critically damped spring: eases in AND out, never overshoots. */
export interface Spring {
  x: number;
  v: number;
}

/**
 * Exact step of a critically damped spring towards `target` (`omega`, rad/s, sets how quickly it
 * settles: about 4.7 / omega seconds). Unlike exponential smoothing it starts gently, so a camera
 * driven by it never jerks when the target jumps.
 */
export function springTo(spring: Spring, target: number, omega: number, dt: number): void {
  if (dt <= 0) return;
  const delta = spring.x - target;
  const temp = (spring.v + omega * delta) * dt;
  const e = Math.exp(-omega * dt);
  spring.x = target + (delta + temp) * e;
  spring.v = (spring.v - omega * temp) * e;
}
