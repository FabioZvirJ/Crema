import { getFlavorLook } from '../scene/flavorLook';

/** What goes on the card: the gelato as it was served, and its comanda. */
export interface ShareCardData {
  /** A frame of the vitrine with the gelato served; without WebGL the card draws the scoops. */
  readonly photo: CanvasImageSource | null;
  readonly photoSize?: { readonly width: number; readonly height: number };
  readonly ticketNo: number;
  readonly vesselName: string;
  readonly flavors: ReadonlyArray<{ readonly id: string; readonly name: string }>;
  readonly site: string;
}

const W = 1080;
const H = 1920;
const CREAM = '#f1e6d4';
const CREAM_LIGHT = '#faf4ea';
const OCHRE = '#d09a36';
const BURGUNDY = '#6e2a30';
const INK = '#2b1a14';
const MUTED = '#7a6355';
const SERIF = '"Cormorant Garamond Variable", "Cormorant Garamond", Georgia, serif';
const SANS = '"Plus Jakarta Sans Variable", "Plus Jakarta Sans", system-ui, sans-serif';
const ORDINALS = ['1ª bola', '2ª bola', '3ª bola'];

export const SHARE_CARD_FILE = 'meu-gelato-crema-lab.png';

/** The share text, also used when the browser can only share a link. */
export function shareCardText(data: Pick<ShareCardData, 'vesselName' | 'flavors'>): string {
  const names = data.flavors.map((f) => f.name.toLowerCase());
  const list = names.length > 1 ? `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}` : names[0] ?? '';
  return `Montei o meu gelato no laboratório da crema lab: ${data.vesselName.toLowerCase()} com ${list}.`;
}

/** A 1080 x 1920 card (a story): awning, the gelato in an arch, the comanda underneath. */
export async function drawShareCard(data: ShareCardData): Promise<HTMLCanvasElement | null> {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  try {
    await Promise.all([
      document.fonts?.load(`italic 500 96px ${SERIF}`),
      document.fonts?.load(`500 60px ${SERIF}`),
      document.fonts?.load(`700 28px ${SANS}`),
    ]);
  } catch {
    // the fallbacks in the font stacks are fine
  }

  ctx.fillStyle = CREAM;
  ctx.fillRect(0, 0, W, H);

  // the awning, scalloped, like the top of every page
  ctx.fillStyle = OCHRE;
  ctx.fillRect(0, 0, W, 96);
  const scallop = 60;
  for (let x = 0; x < W + scallop; x += scallop) {
    ctx.beginPath();
    ctx.arc(x + scallop / 2, 96, scallop / 2, 0, Math.PI);
    ctx.fill();
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = INK;
  ctx.font = `italic 500 64px ${SERIF}`;
  ctx.fillText('crema lab', W / 2, 220);
  ctx.fillStyle = MUTED;
  ctx.font = `700 24px ${SANS}`;
  spaced(ctx, `COMANDA Nº ${String(data.ticketNo).padStart(3, '0')}  ·  FEITO NA HORA`, W / 2, 272, 4);

  // the gelato in the arch of the house
  const ax = 140;
  const ay = 320;
  const aw = W - 2 * ax;
  const ah = 960;
  archPath(ctx, ax, ay, aw, ah);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = CREAM_LIGHT;
  ctx.fillRect(ax, ay, aw, ah);
  if (data.photo && data.photoSize) drawCover(ctx, data.photo, data.photoSize, ax, ay, aw, ah);
  else drawScoops(ctx, data.flavors, W / 2, ay + ah * 0.62);
  ctx.restore();
  archPath(ctx, ax, ay, aw, ah);
  ctx.lineWidth = 14;
  ctx.strokeStyle = OCHRE;
  ctx.stroke();

  // the comanda
  ctx.fillStyle = INK;
  ctx.font = `500 76px ${SERIF}`;
  ctx.fillText('Meu gelato,', W / 2, 1400);
  ctx.font = `italic 500 76px ${SERIF}`;
  ctx.fillStyle = BURGUNDY;
  ctx.fillText('montado na hora.', W / 2, 1482);

  let y = 1580;
  data.flavors.forEach((flavor, i) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = MUTED;
    ctx.font = `700 22px ${SANS}`;
    spaced(ctx, (ORDINALS[i] ?? '').toUpperCase(), 190, y, 3, 'left');
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.font = `500 46px ${SERIF}`;
    ctx.fillText(flavor.name.toLowerCase(), W - 190, y + 4);
    ctx.strokeStyle = 'rgba(122, 99, 85, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 8]);
    ctx.beginPath();
    ctx.moveTo(190, y + 26);
    ctx.lineTo(W - 190, y + 26);
    ctx.stroke();
    ctx.setLineDash([]);
    y += 78;
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = MUTED;
  ctx.font = `700 22px ${SANS}`;
  spaced(ctx, `${data.vesselName.toUpperCase()}  ·  ${data.site.toUpperCase()}`, W / 2, H - 70, 3);
  return canvas;
}

function archPath(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  const r = w / 2;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  ctx.lineTo(x, y + r);
  ctx.arc(x + r, y + r, r, Math.PI, 0);
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
}

/** Draws `image` to cover the box, centred (like object-fit: cover). */
function drawCover(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  size: { readonly width: number; readonly height: number },
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const scale = Math.max(w / size.width, h / size.height);
  const sw = w / scale;
  const sh = h / scale;
  ctx.drawImage(image, (size.width - sw) / 2, (size.height - sh) / 2, sw, sh, x, y, w, h);
}

/** Without a full-canvas WebGL frame: layered crema domes over an artisanal cone with waffle hatching. */
function drawScoops(
  ctx: CanvasRenderingContext2D,
  flavors: ShareCardData['flavors'],
  cx: number,
  coneTop: number,
): void {
  // Warm woven waffle cone
  ctx.save();
  ctx.fillStyle = '#d39a54';
  ctx.beginPath();
  ctx.moveTo(cx - 122, coneTop);
  ctx.lineTo(cx + 122, coneTop);
  ctx.lineTo(cx, coneTop + 306);
  ctx.closePath();
  ctx.fill();
  ctx.clip();

  ctx.strokeStyle = 'rgba(92, 48, 18, 0.22)';
  ctx.lineWidth = 3;
  for (let offset = -240; offset <= 240; offset += 36) {
    ctx.beginPath();
    ctx.moveTo(cx + offset - 90, coneTop - 10);
    ctx.lineTo(cx + offset + 110, coneTop + 310);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(cx + offset + 90, coneTop - 10);
    ctx.lineTo(cx + offset - 110, coneTop + 310);
    ctx.stroke();
  }
  ctx.restore();

  // Stacked artisanal gelato domes with radial highlight sheen
  flavors.forEach((flavor, i) => {
    const look = getFlavorLook(flavor.id);
    const cy = coneTop - 68 - i * 144;
    const r = 128 - i * 5;

    ctx.save();
    const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.14, cx, cy, r);
    grad.addColorStop(0, '#fff9ee');
    grad.addColorStop(0.28, look.base);
    grad.addColorStop(1, look.swirl ?? '#3b2016');

    ctx.fillStyle = look.base;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.55;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });
}

/** Letter-spaced text (canvas has no letter-spacing everywhere yet). */
function spaced(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  spacing: number,
  align: 'center' | 'left' = 'center',
): void {
  const chars = [...text];
  const widths = chars.map((c) => ctx.measureText(c).width);
  const total = widths.reduce((a, b) => a + b, 0) + spacing * (chars.length - 1);
  const previous = ctx.textAlign;
  ctx.textAlign = 'left';
  let at = align === 'center' ? x - total / 2 : x;
  chars.forEach((c, i) => {
    ctx.fillText(c, at, y);
    at += widths[i]! + spacing;
  });
  ctx.textAlign = previous;
}

/** Shares the card as an image where the browser can, otherwise downloads it. */
export async function shareOrSave(canvas: HTMLCanvasElement, text: string): Promise<'shared' | 'saved' | 'failed'> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) return 'failed';
  const file = new File([blob], SHARE_CARD_FILE, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file], text });
      return 'shared';
    }
  } catch (error) {
    // the person closed the share sheet: nothing to do
    if (error instanceof DOMException && error.name === 'AbortError') return 'failed';
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = SHARE_CARD_FILE;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}
