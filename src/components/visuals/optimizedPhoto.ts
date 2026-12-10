/**
 * The photographed tubs are kept as PNG sources (about 700 KB each) and served as WebP (about
 * 50 KB), built next to them by the Vite plugin in vite.config.ts. Data can keep naming the source.
 */
export function optimizedPhoto(url: string): string {
  return url.replace(/(\/assets\/images\/vitrine\/[^/]+)\.png$/i, '$1.webp');
}
