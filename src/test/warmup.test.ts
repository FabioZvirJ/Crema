import { describe, expect, it, vi } from 'vitest';

describe('opening warm-up', () => {
  it('waits for every part, including ones registered while waiting, and ends the warm-up', async () => {
    vi.resetModules();
    const warmup = await import('@/app/warmup');
    warmup.beginWarmup();
    let releaseA: () => void = () => undefined;
    let releaseB: () => void = () => undefined;
    warmup.holdOpening(new Promise<void>((resolve) => (releaseA = resolve)));
    const progress: number[] = [];
    warmup.onWarmupProgress((p) => progress.push(p));
    let finished = false;
    const done = warmup.finishWarmup(5000).then(() => (finished = true));
    warmup.holdOpening(new Promise<void>((resolve) => (releaseB = resolve)));
    releaseA();
    await new Promise((r) => setTimeout(r, 10));
    expect(finished).toBe(false);
    releaseB();
    await done;
    expect(finished).toBe(true);
    expect(warmup.isWarming()).toBe(false);
    expect(progress.at(-1)).toBe(1);
  });

  it('a failing part does not keep the awning down', async () => {
    vi.resetModules();
    const warmup = await import('@/app/warmup');
    warmup.beginWarmup();
    warmup.holdOpening(Promise.reject(new Error('404')));
    await warmup.finishWarmup(5000);
    expect(warmup.isWarming()).toBe(false);
  });

  it('never waits past its cap', async () => {
    vi.resetModules();
    const warmup = await import('@/app/warmup');
    warmup.beginWarmup();
    warmup.holdOpening(new Promise(() => undefined));
    const started = Date.now();
    await warmup.finishWarmup(60);
    expect(Date.now() - started).toBeLessThan(1000);
    expect(warmup.isWarming()).toBe(false);
  });

  it('ignores parts once the warm-up is over', async () => {
    vi.resetModules();
    const warmup = await import('@/app/warmup');
    let seen = -1;
    warmup.onWarmupProgress((p) => (seen = p));
    warmup.holdOpening(new Promise(() => undefined));
    expect(seen).toBe(-1);
  });
});
