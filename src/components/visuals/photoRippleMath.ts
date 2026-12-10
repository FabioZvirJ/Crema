/** The pure half of the photo ripple: where the photograph actually sits on screen. */

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/**
 * One axis of a computed `object-position` ("50%", "8%", "12px") as the offset of the content
 * inside the element, given how much room is left over (negative when the content overflows).
 */
export function objectOffset(token: string | undefined, free: number): number {
  if (!token) return free * 0.5;
  const number = Number.parseFloat(token);
  if (!Number.isFinite(number)) return free * 0.5;
  return token.trim().endsWith('%') ? (free * number) / 100 : number;
}

/**
 * Where an `object-fit: cover` image's pixels land on screen. `element` is the img's bounding
 * rect, so CSS scale and translate (hover zoom, scroll-driven glide) are already in it.
 */
export function coverContentBox(
  element: Box,
  natural: readonly [number, number],
  objectPosition: string,
): Box {
  const [naturalWidth, naturalHeight] = natural;
  const scale = Math.max(element.width / naturalWidth, element.height / naturalHeight);
  const width = naturalWidth * scale;
  const height = naturalHeight * scale;
  // percentages follow the scaled box; the photos here only ever use percentages
  const [x, y] =objectPosition.trim().split(/\s+/);
  return {
    left: element.left + objectOffset(x, element.width - width),
    top: element.top + objectOffset(y, element.height - height),
    width,
    height,
  };
}

/**
 * The affine map from the canvas's uv (0..1, y up) to texture uv (y up, as uploaded flipped):
 * texture = offset + uv * scale. Sampling through it puts every texel exactly over the same
 * pixel of the img underneath, so the canvas can fade in without the photo moving.
 */
export function textureTransform(canvas: Box, content: Box): readonly [number, number, number, number] {
  const scaleX = canvas.width / content.width;
  const scaleY = canvas.height / content.height;
  const offsetX = (canvas.left - content.left) / content.width;
  const offsetY = 1 - (canvas.top + canvas.height - content.top) / content.height;
  return [offsetX, offsetY, scaleX, scaleY];
}
