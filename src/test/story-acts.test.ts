import { describe, expect, it } from 'vitest';
import { FLAVORS_CATALOG } from '@/domain/flavors';
import { STORY_ACTS, splitEmphasis } from '@/domain/storyActs';

describe('A Montagem — story data', () => {
  it('numbers the acts in order and only ever adds layers', () => {
    STORY_ACTS.forEach((act, index) => {
      expect(act.number).toBe(index + 1);
      const previous = STORY_ACTS[index - 1];
      if (!previous) return;
      // The stack of the previous act is the start of this one: scrolling down never swaps balls.
      expect(act.scene.scoops.slice(0, previous.scene.scoops.length)).toEqual(previous.scene.scoops);
      expect(act.scene.vesselId).toBe(previous.scene.vesselId);
    });
  });

  it('uses only flavors that exist in the catalog, and names the ball each act adds', () => {
    const ids = new Set(FLAVORS_CATALOG.map((f) => f.id));
    for (const act of STORY_ACTS) {
      for (const scoop of act.scene.scoops) expect(ids.has(scoop)).toBe(true);
      if (act.layer.flavorId) {
        expect(act.scene.scoops.at(-1)).toBe(act.layer.flavorId);
      }
    }
  });

  it('splits *emphasis* markers in title lines', () => {
    expect(splitEmphasis('sem *atalhos*.')).toEqual([
      { text: 'sem ', em: false },
      { text: 'atalhos', em: true },
      { text: '.', em: false },
    ]);
  });
});
