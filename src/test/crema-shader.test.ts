import { describe, expect, it } from 'vitest';
import { cropOf, parsePosition } from '@/features/landing/cremaShader';

describe('montage shader: crops like object-fit cover', () => {
  it('reads CSS object-position', () => {
    expect(parsePosition(undefined)).toEqual([0.5, 0.5]);
    expect(parsePosition('50% 40%')).toEqual([0.5, 0.4]);
    expect(parsePosition('center top')).toEqual([0.5, 0]);
    expect(parsePosition('nonsense')).toEqual([0.5, 0.5]);
  });

  it('cuts the sides of a wide picture and the top and bottom of a tall one', () => {
    expect(cropOf(2, 1, [0.5, 0.5])).toEqual([0.25, 0, 0.5, 1]);
    const [x, y, w, h] = cropOf(0.5, 1, [0.5, 0]);
    expect([x, w, h]).toEqual([0, 1, 0.5]);
    // "top" keeps the top of the picture: in uv, y up, that is the upper half
    expect(y).toBeCloseTo(0.5, 9);
  });
});
