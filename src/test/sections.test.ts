import { describe, expect, it } from 'vitest';
import { SECTIONS, activeRouteFromTops, sectionIdForRoute } from '@/app/sections';

describe('sections', () => {
  it('gives every route a place on the page', () => {
    expect(sectionIdForRoute('/')).toBe('inicio');
    expect(sectionIdForRoute('/lab')).toBe('lab');
    expect(sectionIdForRoute('/collabs')).toBe('encontros');
    expect(new Set(SECTIONS.map((s) => s.id)).size).toBe(SECTIONS.length);
  });

  it('marks as active the last section that crossed 40% of the viewport', () => {
    const vh = 1000;
    // at the very top only the first section has started
    expect(activeRouteFromTops({ inicio: 0, sobre: 900, sabores: 2000 }, vh)).toBe('/');
    // "sobre" is above the reading line (400px), "sabores" is not yet
    expect(activeRouteFromTops({ inicio: -900, sobre: 350, sabores: 1400 }, vh)).toBe('/sobre');
    // exactly on the line counts as started
    expect(activeRouteFromTops({ inicio: -2000, sobre: -1000, sabores: 400 }, vh)).toBe('/sabores');
    // sections that are not mounted yet (lazy) are skipped, not treated as passed
    expect(activeRouteFromTops({ inicio: -5000, sabores: -1200, unidades: 300 }, vh)).toBe('/unidades');
  });

  it('falls back to home when nothing is measurable', () => {
    expect(activeRouteFromTops({}, 800)).toBe('/');
  });
});
