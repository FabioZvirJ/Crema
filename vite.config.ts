import { defineConfig } from 'vitest/config';
import type { Connect, Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath, URL } from 'node:url';
import {
  DEFAULT_ROBOTS,
  DEFAULT_SITE_URL,
  ROUTE_SEO,
  canonicalPathFor,
  type RouteSeoMetadata,
  type SeoAppRoute,
} from './src/config/routeSeoData.ts';

/**
 * Same split as vercel.json: the hashed build output (/_app/) is immutable; the public photos,
 * textures and light map keep their names when they are replaced, so they are kept a day only.
 */
function cachePolicyFor(url: string): string {
  if (url.startsWith('/_app/')) return 'public, max-age=31536000, immutable';
  if (/^\/(assets|textures|env)\//.test(url)) return 'public, max-age=86400, stale-while-revalidate=604800';
  return 'public, max-age=0, must-revalidate';
}

/**
 * Staff-level HTTP Security Headers plugin for Vite dev and preview servers.
 * Mirrors the production headers configured in `public/_headers` and `vercel.json`.
 */
function securityHeadersPlugin(): Plugin {
  const baseSecurityHeaders: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Permissions-Policy':
      'accelerometer=(), camera=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
  };

  const previewOnlyHeaders: Record<string, string> = {
    ...baseSecurityHeaders,
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains; preload',
    'Content-Security-Policy':
      "default-src 'self'; script-src 'self'; style-src 'self'; font-src 'self' data:; img-src 'self' data: blob: https://tile.openstreetmap.org; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  };

  const applyHeaders =
    (headers: Record<string, string>, withCachePolicy: boolean): Connect.NextHandleFunction =>
    (req, res, next) => {
      for (const [key, value] of Object.entries(headers)) {
        res.setHeader(key, value);
      }
      if (withCachePolicy) {
        const url = req.url ?? '/';
        res.setHeader('Cache-Control', cachePolicyFor(url));
      }
      next();
    };

  return {
    name: 'crema-security-headers',
    configureServer(server) {
      server.middlewares.use(applyHeaders(baseSecurityHeaders, false));
    },
    configurePreviewServer(server) {
      server.middlewares.use(applyHeaders(previewOnlyHeaders, true));
    },
  };
}

/**
 * The 3D scenes load their photographs as WebP: the cut-out tubs and cones (PNG sources, about
 * 700 KB each) and the material photographs (JPEG sources, about 600 KB each) come down to a tenth
 * of that. The WebP files are committed next to their sources; this plugin rebuilds any of them
 * whose source is newer, at startup and whenever a source changes while the dev server runs. Where
 * ImageMagick is missing (CI), the committed files are used as they are.
 */
const WEBP_SOURCES: ReadonlyArray<{ readonly dir: string; readonly ext: string; readonly quality: string }> = [
  { dir: 'public/assets/images/vitrine', ext: '.png', quality: '82' },
  { dir: 'public/textures', ext: '.jpg', quality: '80' },
];

function webpFor(source: string): string {
  return source.replace(/\.(png|jpe?g)$/i, '.webp');
}

function refreshWebp(source: string): boolean {
  const target = webpFor(source);
  if (existsSync(target) && statSync(target).mtimeMs >= statSync(source).mtimeMs) return false;
  const quality = WEBP_SOURCES.find((s) => source.includes(s.dir))?.quality ?? '82';
  execFileSync('magick', [
    source,
    '-quality',
    quality,
    '-define',
    'webp:alpha-quality=90',
    '-define',
    'webp:method=6',
    target,
  ]);
  return true;
}

function optimizedImagesPlugin(): Plugin {
  let available = true;
  const refreshAll = () => {
    if (!available) return;
    for (const { dir, ext } of WEBP_SOURCES) {
      if (!existsSync(dir)) continue;
      for (const name of readdirSync(dir)) {
        if (!name.toLowerCase().endsWith(ext)) continue;
        try {
          refreshWebp(join(dir, name));
        } catch {
          available = false;
          return;
        }
      }
    }
  };
  return {
    name: 'crema-optimized-images',
    // before the dev server lists the public folder: a file it has not seen is served as the page
    config: refreshAll,
    buildStart: refreshAll,
    configureServer(server) {
      const onChange = (file: string) => {
        if (!available || !WEBP_SOURCES.some((s) => file.includes(s.dir) && file.toLowerCase().endsWith(s.ext))) return;
        try {
          if (refreshWebp(file)) server.config.logger.info(`webp: ${webpFor(file)}`);
        } catch {
          available = false;
        }
      };
      server.watcher.add(WEBP_SOURCES.map((s) => s.dir));
      server.watcher.on('add', onChange);
      server.watcher.on('change', onChange);
    },
    closeBundle() {
      // Strip raw PNG/JPG source files from dist/ whenever their optimized WebP sibling is present
      for (const { dir, ext } of WEBP_SOURCES) {
        const distDir = dir.replace(/^public\//, 'dist/');
        if (!existsSync(distDir)) continue;
        for (const name of readdirSync(distDir)) {
          if (!name.toLowerCase().endsWith(ext)) continue;
          const full = join(distDir, name);
          if (existsSync(webpFor(full))) rmSync(full);
        }
      }
    },
  };
}

function resolveBuildSiteUrl(): string {
  const explicit = process.env.VITE_SITE_URL?.trim().replace(/\/+$/, '');
  if (explicit && /^https?:\/\//i.test(explicit)) {
    return explicit;
  }
  const vercelProd = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim().replace(/\/+$/, '');
  if (vercelProd) {
    return vercelProd.startsWith('http') ? vercelProd : `https://${vercelProd}`;
  }
  const vercelPreview = process.env.VERCEL_URL?.trim().replace(/\/+$/, '');
  if (vercelPreview) {
    return vercelPreview.startsWith('http') ? vercelPreview : `https://${vercelPreview}`;
  }
  return DEFAULT_SITE_URL;
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function replaceMetaContent(html: string, attrKey: 'name' | 'property', attrVal: string, content: string): string {
  const escaped = escapeHtmlAttr(content);
  const pattern = new RegExp(
    `(<meta\\s+[^>]*${attrKey}="${attrVal}"[^>]*\\bcontent=")[^"]*("[^>]*>)`,
    'is'
  );
  if (pattern.test(html)) {
    return html.replace(pattern, `$1${escaped}$2`);
  }
  const reversedPattern = new RegExp(
    `(<meta\\s+[^>]*\\bcontent=")[^"]*("[^>]*${attrKey}="${attrVal}"[^>]*>)`,
    'is'
  );
  return html.replace(reversedPattern, `$1${escaped}$2`);
}

function injectRouteMetadata(
  html: string,
  route: SeoAppRoute,
  meta: RouteSeoMetadata,
  siteUrl: string
): string {
  const canonicalUrl = `${siteUrl}${canonicalPathFor(route)}`;
  let out = html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(meta.title)}</title>`);
  out = out.replace(
    /(<link\s+[^>]*rel="canonical"[^>]*\bhref=")[^"]*("[^>]*>)/i,
    `$1${escapeHtmlAttr(canonicalUrl)}$2`
  );
  out = replaceMetaContent(out, 'name', 'description', meta.description);
  out = replaceMetaContent(out, 'name', 'robots', meta.robots ?? DEFAULT_ROBOTS);
  out = replaceMetaContent(out, 'name', 'keywords', meta.keywords);
  out = replaceMetaContent(out, 'property', 'og:title', meta.ogTitle);
  out = replaceMetaContent(out, 'property', 'og:description', meta.ogDescription);
  out = replaceMetaContent(out, 'property', 'og:url', canonicalUrl);
  out = replaceMetaContent(out, 'name', 'twitter:title', meta.ogTitle);
  out = replaceMetaContent(out, 'name', 'twitter:description', meta.ogDescription);
  return out;
}

/**
 * Resolves production domain URL across index.html, robots.txt, sitemap.xml,
 * and emits per-route static HTML entrypoints so non-JS crawlers see route-specific metadata.
 */
function seoBuildPlugin(): Plugin {
  const siteUrl = resolveBuildSiteUrl();
  let outDir = 'dist';

  return {
    name: 'crema-seo-build',
    configResolved(resolved) {
      outDir = resolved.build.outDir;
    },
    transformIndexHtml(html) {
      return siteUrl === DEFAULT_SITE_URL ? html : html.split(DEFAULT_SITE_URL).join(siteUrl);
    },
    closeBundle() {
      const distRoot = join(dirname(fileURLToPath(import.meta.url)), outDir);
      const indexHtmlPath = join(distRoot, 'index.html');
      if (!existsSync(indexHtmlPath)) return;

      if (siteUrl !== DEFAULT_SITE_URL) {
        for (const staticFile of ['robots.txt', 'sitemap.xml']) {
          const filePath = join(distRoot, staticFile);
          if (existsSync(filePath)) {
            const content = readFileSync(filePath, 'utf8');
            writeFileSync(filePath, content.split(DEFAULT_SITE_URL).join(siteUrl), 'utf8');
          }
        }
      }

      const baseHtml = readFileSync(indexHtmlPath, 'utf8');
      for (const [route, meta] of Object.entries(ROUTE_SEO) as [SeoAppRoute, RouteSeoMetadata][]) {
        if (route === '/') continue;
        const routeDir = join(distRoot, route.slice(1));
        mkdirSync(routeDir, { recursive: true });
        writeFileSync(join(routeDir, 'index.html'), injectRouteMetadata(baseHtml, route, meta, siteUrl), 'utf8');
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), securityHeadersPlugin(), seoBuildPlugin(), optimizedImagesPlugin()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    // hashed bundles live apart from public/assets (photos with fixed names), so only they are immutable
    assetsDir: '_app',
    sourcemap: false, // Prevent source code leakage in production bundles
    // three.js lives in its own lazy chunk (GelatoScene), only fetched on /lab.
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/react/') || id.includes('/node_modules/react-dom/') || id.includes('/node_modules/scheduler/')) {
            return 'vendor';
          }
          if (id.includes('/node_modules/lucide-react/')) {
            return 'icons';
          }
          return undefined;
        },
      },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: true,
  },
});
