import { describe, expect, it } from 'vitest';
import { BEATS, SHOTS, actAt, beatOpacity, cameraAt, lampGlowAt, monotoneCubic } from '@/features/home3d/journey';

const STEP = 0.001;

describe('journey: the camera through the house', () => {
  it('starts and ends exactly on the first and the last shot', () => {
    const first = SHOTS[0]!;
    const last = SHOTS[SHOTS.length - 1]!;
    expect(cameraAt(0).position).toEqual(first.position);
    expect(cameraAt(1).target).toEqual(last.target);
    expect(cameraAt(-3).fov).toBe(first.fov);
    expect(cameraAt(9).fov).toBe(last.fov);
  });

  it('passes through every key frame', () => {
    for (const shot of SHOTS) {
      const at = cameraAt(shot.p);
      shot.position.forEach((v, i) => expect(at.position[i]).toBeCloseTo(v, 6));
      shot.target.forEach((v, i) => expect(at.target[i]).toBeCloseTo(v, 6));
      expect(at.fov).toBeCloseTo(shot.fov, 6);
    }
  });

  it('never jumps: a tiny step in progress is a tiny step of the camera', () => {
    let prev = cameraAt(0);
    for (let p = STEP; p <= 1 + 1e-9; p += STEP) {
      const cur = cameraAt(p);
      for (let i = 0; i < 3; i += 1) {
        expect(Math.abs(cur.position[i]! - prev.position[i]!)).toBeLessThan(0.1);
        expect(Math.abs(cur.target[i]! - prev.target[i]!)).toBeLessThan(0.05);
      }
      expect(Math.abs(cur.fov - prev.fov)).toBeLessThan(0.1);
      prev = cur;
    }
  });

  it('never overshoots a key frame (no bounce)', () => {
    for (let i = 0; i < SHOTS.length - 1; i += 1) {
      const a = SHOTS[i]!;
      const b = SHOTS[i + 1]!;
      for (let p = a.p; p <= b.p; p += STEP) {
        const at = cameraAt(p);
        for (let k = 0; k < 3; k += 1) {
          const lo = Math.min(a.position[k]!, b.position[k]!) - 1e-6;
          const hi = Math.max(a.position[k]!, b.position[k]!) + 1e-6;
          expect(at.position[k]!).toBeGreaterThanOrEqual(lo);
          expect(at.position[k]!).toBeLessThanOrEqual(hi);
        }
      }
    }
  });

  it('crosses the door plane through the arch (x within the opening, below its top)', () => {
    for (let p = 0.3; p <= 0.7; p += STEP) {
      const { position } = cameraAt(p);
      if (Math.abs(position[2]) < 0.35) {
        expect(Math.abs(position[0])).toBeLessThan(1.2);
        expect(position[1]).toBeLessThan(3.5);
      }
    }
  });
});

describe('journey: the rest of the choreography', () => {
  it('lights the lamps one after the other', () => {
    expect(lampGlowAt(0.3, 0)).toBe(0);
    expect(lampGlowAt(1, 2)).toBe(1);
    for (let i = 0; i < 2; i += 1) expect(lampGlowAt(0.5, i)).toBeGreaterThanOrEqual(lampGlowAt(0.5, i + 1));
  });

  it('shows one text beat at a time', () => {
    for (let p = 0; p <= 1; p += 0.01) {
      const visible = BEATS.filter((b) => beatOpacity(p, b.id) > 0.5).length;
      expect(visible).toBeLessThanOrEqual(1);
    }
    expect(beatOpacity(0, 'title')).toBe(1);
    expect(beatOpacity(1, 'entrar')).toBe(1);
  });

  it('monotoneCubic eases in and out at the ends, is monotone, and stays inside a plateau', () => {
    const line = monotoneCubic([0, 1, 2], [0, 1, 2]);
    expect(line(1)).toBeCloseTo(1, 9);
    expect(line(0.1)).toBeLessThan(0.1);
    expect(line(1.9)).toBeGreaterThan(1.9);
    let prev = -Infinity;
    for (let x = 0; x <= 2; x += 0.01) {
      expect(line(x)).toBeGreaterThanOrEqual(prev);
      prev = line(x);
    }
    const plateau = monotoneCubic([0, 1, 2], [0, 5, 5]);
    for (let x = 1; x <= 2; x += 0.05) expect(plateau(x)).toBeLessThanOrEqual(5 + 1e-9);
  });
});

describe('journey: four acts in one take', () => {
  it('walks pavement, arch, vitrine and invitation, in order', () => {
    expect([0, 0.2, 0.4, 0.7, 0.95, 1].map(actAt)).toEqual([0, 0, 1, 2, 3, 3]);
    // each line of copy is shown during its own act
    const acts = { fachada: 0, escola: 1, vitrine: 2, entrar: 3 } as const;
    for (const [id, act] of Object.entries(acts)) {
      const beat = BEATS.find((b) => b.id === id)!;
      expect(actAt(beat.fadeIn)).toBe(act);
    }
  });

  it('travels along the vitrine from one end to the other', () => {
    expect(cameraAt(0.61).position[0]).toBeLessThan(-1.5);
    expect(cameraAt(0.81).position[0]).toBeGreaterThan(1.5);
    for (let p = 0.61; p < 0.81; p += STEP) expect(cameraAt(p + STEP).position[0]).toBeGreaterThanOrEqual(cameraAt(p).position[0]);
  });
});

describe('motion helpers', () => {
  it('springTo eases in, settles on the target and never overshoots', async () => {
    const { springTo } = await import('@/features/lab/scene/math');
    const s = { x: 0, v: 0 };
    const xs: number[] = [];
    for (let i = 0; i < 240; i += 1) {
      springTo(s, 1, 6, 1 / 60);
      xs.push(s.x);
    }
    // starts gently: the first frame moves less than an exponential smoother would
    expect(xs[0]!).toBeLessThan(1 - Math.exp(-6 / 60));
    for (let i = 1; i < xs.length; i += 1) {
      expect(xs[i]!).toBeGreaterThanOrEqual(xs[i - 1]! - 1e-12);
      expect(xs[i]!).toBeLessThanOrEqual(1 + 1e-9);
    }
    expect(xs[xs.length - 1]!).toBeCloseTo(1, 3);
  });

  it('damp gives the same result whatever the frame rate', async () => {
    const { damp } = await import('@/features/lab/scene/math');
    let a = 0;
    for (let i = 0; i < 60; i += 1) a = damp(a, 1, 5, 1 / 60);
    let b = 0;
    for (let i = 0; i < 144; i += 1) b = damp(b, 1, 5, 1 / 144);
    expect(a).toBeCloseTo(b, 9);
  });
});
