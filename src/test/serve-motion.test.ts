import { describe, expect, it } from 'vitest';
import {
  PRESENT_DURATION,
  SCOOP_DURATION,
  SERVE_STEPS,
  serveDuration,
  servePose,
} from '@/features/lab/experience/serveMotion';

const TUBS = [-2.5, 1.1, 3.3];
const STATION = 0;

describe('servePose — the gelatiere serving a gelato', () => {
  it('stands still at the cone before the serve starts', () => {
    const pose = servePose(0, TUBS, STATION);
    expect(pose.phase).toBe('idle');
    expect(pose.x).toBe(STATION);
    expect(pose.placed).toBe(0);
  });

  it('walks to the tub of each ball, in order, and back to the cone', () => {
    TUBS.forEach((tubX, i) => {
      const atTub = servePose(i * SCOOP_DURATION + SERVE_STEPS.walk + SERVE_STEPS.dip / 2, TUBS, STATION);
      expect(atTub.phase).toBe('dip');
      expect(atTub.x).toBeCloseTo(tubX, 5);
      const placing = servePose(
        (i + 1) * SCOOP_DURATION - SERVE_STEPS.place / 2,
        TUBS,
        STATION
      );
      expect(placing.phase).toBe('place');
      expect(placing.x).toBe(STATION);
    });
  });

  it('only carries a ball between scooping it and setting it down', () => {
    for (let t = 0.01; t < serveDuration(TUBS.length); t += 0.05) {
      const pose = servePose(t, TUBS, STATION);
      if (pose.phase === 'walk' || pose.phase === 'dip' || pose.phase === 'present' || pose.phase === 'done') {
        expect(pose.ball).toBe(0);
      }
      if (pose.phase === 'lift' || pose.phase === 'back') expect(pose.ball).toBe(1);
    }
  });

  it('adds one ball per scoop and never takes one away', () => {
    let last = 0;
    for (let t = 0; t <= serveDuration(TUBS.length) + 0.5; t += 0.02) {
      const { placed } = servePose(t, TUBS, STATION);
      expect(placed).toBeGreaterThanOrEqual(last);
      expect(placed - last).toBeLessThanOrEqual(1);
      last = placed;
    }
    expect(last).toBe(TUBS.length);
  });

  it('presents the gelato and then rests, done', () => {
    const end = TUBS.length * SCOOP_DURATION;
    expect(servePose(end + PRESENT_DURATION * 0.5, TUBS, STATION).phase).toBe('present');
    const done = servePose(end + PRESENT_DURATION + 0.01, TUBS, STATION);
    expect(done.phase).toBe('done');
    expect(done.present).toBe(0);
    expect(done.x).toBe(STATION);
  });

  it('moves smoothly: no jump in position between two close moments', () => {
    let prev = servePose(0, TUBS, STATION);
    for (let t = 0.01; t < serveDuration(TUBS.length); t += 0.01) {
      const pose = servePose(t, TUBS, STATION);
      expect(Math.abs(pose.x - prev.x)).toBeLessThan(0.12);
      expect(Math.abs(pose.reach - prev.reach)).toBeLessThan(0.12);
      prev = pose;
    }
  });
});
