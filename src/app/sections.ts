import type { AppRoute } from './router';

/**
 * The site is one page. Every route is just a place on it: navigating to a route scrolls to
 * its section, and scrolling past a section marks its route as the active one.
 *
 * Order matters: it is the order of the sections on the page.
 */
export const SECTIONS: ReadonlyArray<{ readonly route: AppRoute; readonly id: string | null }> =
  Object.freeze([
    { route: '/', id: 'inicio' },
    { route: '/sobre', id: 'sobre' },
    { route: '/sabores', id: 'sabores' },
    { route: '/lab', id: 'lab' },
    { route: '/unidades', id: 'unidades' },
    { route: '/collabs', id: 'encontros' },
    { route: '/contato', id: 'contato' },
  ]);

export function sectionIdForRoute(route: AppRoute): string | null {
  return SECTIONS.find((s) => s.route === route)?.id ?? null;
}

/**
 * The route whose section is on the reading line: the last section that has started above
 * 40% of the viewport. `tops` maps a section id to its distance from the top of the viewport.
 */
export function activeRouteFromTops(
  tops: Readonly<Record<string, number>>,
  viewportHeight: number
): AppRoute {
  const line = viewportHeight * 0.4;
  let active: AppRoute = '/';
  for (const section of SECTIONS) {
    const top = section.id ? tops[section.id] : undefined;
    if (top !== undefined && top <= line) active = section.route;
  }
  return active;
}
