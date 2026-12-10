import { describe, expect, it } from 'vitest';
import { FrameBudget } from '@/features/lab/scene/frameBudget';

const run = (budget: FrameBudget, seconds: number, frames: number) => {
  for (let i = 0; i < frames; i++) budget.sample(seconds);
};

describe('FrameBudget', () => {
  it('steps down on a machine that only manages a few frames a second', () => {
    let lowered = 0;
    const budget = new FrameBudget(() => {
      lowered += 1;
      return true;
    }, 52);
    run(budget, 0.4, 10); // 2.5 fps: frames the old 0.25 s cut-off threw away
    expect(lowered).toBeGreaterThan(0);
  });

  it('does not step down for one hitch on a fast machine', () => {
    let lowered = 0;
    const budget = new FrameBudget(() => {
      lowered += 1;
      return true;
    }, 52);
    run(budget, 1 / 60, 60);
    budget.sample(0.8);
    run(budget, 1 / 60, 240);
    expect(lowered).toBe(0);
  });

  it('ignores tab switches', () => {
    let lowered = 0;
    const budget = new FrameBudget(() => {
      lowered += 1;
      return true;
    }, 52);
    run(budget, 1 / 60, 30);
    run(budget, 3, 5);
    run(budget, 1 / 60, 30);
    expect(lowered).toBe(0);
  });
});
