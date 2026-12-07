/** The pure half of the montage shader: how a photograph is cropped inside the window. */

/** "50% 40%" (or "center top") as fractions of the free space, like CSS object-position. */
export function parsePosition(value: string | undefined): readonly [number, number] {
  const words: Record<string, number> = { left: 0, top: 0, center: 0.5, right: 1, bottom: 1 };
  const [x = '50%', y = '50%'] = (value ?? '').trim().split(/\s+/).filter(Boolean);
  const read = (part: string) => {
    const word = words[part];
    if (word !== undefined) return word;
    const number = Number.parseFloat(part);
    return Number.isFinite(number) ? Math.min(1, Math.max(0, number / 100)) : 0.5;
  };
  return [read(x), read(y)];
}

/**
 * The part of the texture to sample, as [x, y, width, height] in uv with y up: `object-fit: cover`
 * with the given object-position (whose y runs downwards).
 */
export function cropOf(
  imageAspect: number,
  boxAspect: number,
  position: readonly [number, number],
): [number, number, number, number] {
  const width = imageAspect > boxAspect ? boxAspect / imageAspect : 1;
  const height = imageAspect > boxAspect ? 1 : imageAspect / boxAspect;
  return [(1 - width) * position[0], (1 - height) * (1 - position[1]), width, height];
}
