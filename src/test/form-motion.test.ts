import { describe, expect, it } from 'vitest';
import {
  FORM_TOTAL,
  HOVER_Y,
  MELT_TOTAL,
  PRESS_SQUASH,
  REST_SQUASH,
  T_GATHER,
  buildSwarm,
  formPose,
  meltPose,
  sampleSwarm,
  type BallPose,
} from '@/features/lab/scene/formMotion';

const STEP = 0.005;

function sample(fn: (t: number) => BallPose, total: number): BallPose[] {
  const out: BallPose[] = [];
  for (let t = 0; t <= total + 1e-9; t += STEP) out.push(fn(Math.min(t, total)));
  return out;
}

describe('Form motion: a ball being born from its ingredients', () => {
  const poses = sample(formPose, FORM_TOTAL);

  it('starts as nothing and ends as a settled, full-size ball at rest', () => {
    const first = poses[0]!;
    const last = poses[poses.length - 1]!;
    expect(first.scale).toBe(0);
    expect(last.scale).toBeCloseTo(1, 5);
    expect(last.ballY).toBeCloseTo(0, 5);
    expect(last.released).toBe(true);
    expect(last.squashTarget).toBe(REST_SQUASH);
  });

  it('never grows beyond its final size (no overshoot) and only ever grows', () => {
    for (let i = 1; i < poses.length; i += 1) {
      expect(poses[i]!.scale).toBeLessThanOrEqual(1 + 1e-9);
      expect(poses[i]!.scale).toBeGreaterThanOrEqual(poses[i - 1]!.scale - 1e-9);
    }
  });

  it('only descends: never rebounds above where it has already been', () => {
    for (let i = 1; i < poses.length; i += 1) {
      expect(poses[i]!.ballY).toBeLessThanOrEqual(poses[i - 1]!.ballY + 1e-9);
      expect(poses[i]!.ballY).toBeLessThanOrEqual(HOVER_Y + 1e-9);
      expect(poses[i]!.ballY).toBeGreaterThanOrEqual(-1e-9);
    }
  });

  it('never teleports between frames', () => {
    for (let i = 1; i < poses.length; i += 1) {
      expect(Math.abs(poses[i]!.ballY - poses[i - 1]!.ballY)).toBeLessThan(0.05);
      expect(Math.abs(poses[i]!.scale - poses[i - 1]!.scale)).toBeLessThan(0.1);
    }
  });

  it('presses before it is released, and releases only after touching down', () => {
    const pressedAt = poses.findIndex((p) => p.pressed);
    const releasedAt = poses.findIndex((p) => p.released);
    expect(pressedAt).toBeGreaterThan(0);
    expect(releasedAt).toBeGreaterThan(pressedAt);
    expect(poses[pressedAt]!.squashTarget).toBe(PRESS_SQUASH);
    // by the time it touches the stack the ball is already formed
    expect(poses[pressedAt]!.scale).toBeGreaterThan(0.99);
  });
});

describe('Form motion: melting a ball away', () => {
  const poses = sample(meltPose, MELT_TOTAL);

  it('shrinks monotonically from full size to nothing', () => {
    expect(poses[0]!.scale).toBeCloseTo(1, 5);
    expect(poses[poses.length - 1]!.scale).toBeCloseTo(0, 5);
    for (let i = 1; i < poses.length; i += 1) {
      expect(poses[i]!.scale).toBeLessThanOrEqual(poses[i - 1]!.scale + 1e-9);
    }
  });

  it('slumps (flattens) as it melts and never jumps', () => {
    const last = poses[poses.length - 1]!;
    expect(last.squashTarget).toBeLessThan(REST_SQUASH);
    for (let i = 1; i < poses.length; i += 1) {
      expect(Math.abs(poses[i]!.ballY - poses[i - 1]!.ballY)).toBeLessThan(0.05);
    }
  });
});

describe('Ingredient swarm', () => {
  const swarm = buildSwarm(40, 7, 4);

  it('is deterministic for a given flavour seed', () => {
    expect(buildSwarm(40, 7, 4)).toEqual(swarm);
    expect(buildSwarm(40, 8, 4)).not.toEqual(swarm);
  });

  it('keeps every piece invisible until its turn and ends inside the ball', () => {
    for (const piece of swarm) {
      expect(sampleSwarm(piece, 0, 0).scale).toBe(0);
      const end = sampleSwarm(piece, piece.delay + piece.duration, 0);
      expect(end.scale).toBeCloseTo(0, 5);
      expect(Math.hypot(end.x, end.z)).toBeLessThan(1);
      expect(piece.tone).toBeGreaterThanOrEqual(0);
      expect(piece.tone).toBeLessThan(4);
    }
  });

  it('has delivered every piece before the ball starts to settle', () => {
    for (const piece of swarm) {
      expect(piece.delay + piece.duration).toBeLessThanOrEqual(T_GATHER + 0.2);
    }
  });

  it('falls: every piece starts above where it lands', () => {
    for (const piece of swarm) {
      const early = sampleSwarm(piece, piece.delay + 0.05, 0);
      const late = sampleSwarm(piece, piece.delay + piece.duration * 0.9, 0);
      expect(early.y).toBeGreaterThan(late.y);
    }
  });
});
