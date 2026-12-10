import { describe, expect, it } from 'vitest';
import { coverContentBox, objectOffset, textureTransform } from '@/components/visuals/photoRippleMath';

describe('photo ripple alignment', () => {
  it('reads computed object-position tokens', () => {
    expect(objectOffset('50%', -200)).toBe(-100);
    expect(objectOffset('8%', -100)).toBe(-8);
    expect(objectOffset('12px', -100)).toBe(12);
    expect(objectOffset(undefined, -100)).toBe(-50);
  });

  it('covers a portrait photo into a wider box like object-fit: cover', () => {
    const content = coverContentBox({ left: 0, top: 0, width: 400, height: 400 }, [800, 1200], '50% 50%');
    expect(content).toEqual({ left: 0, top: -100, width: 400, height: 600 });
  });

  it('maps the canvas onto the photo so texels sit over the img pixels', () => {
    // a zoomed img (scale 1.1) inside a 400x400 window: the canvas sees only its middle
    const window = { left: 100, top: 50, width: 400, height: 400 };
    const img = { left: 80, top: 30, width: 440, height: 440 };
    const content = coverContentBox(img, [800, 800], '50% 50%');
    const [ox, oy, sx, sy] = textureTransform(window, content);
    expect(ox).toBeCloseTo(20 / 440);
    expect(sx).toBeCloseTo(400 / 440);
    // y up: the canvas bottom edge is 20px above the content's bottom edge
    expect(oy).toBeCloseTo(20 / 440);
    expect(sy).toBeCloseTo(400 / 440);
    // the far corner lands symmetric
    expect(ox + sx).toBeCloseTo(1 - 20 / 440);
    expect(oy + sy).toBeCloseTo(1 - 20 / 440);
  });
});
