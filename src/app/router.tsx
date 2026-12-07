import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { applyRouteSeo } from '@/config/seo';
import { SECTIONS, activeRouteFromTops } from './sections';

export type AppRoute =
  | '/'
  | '/sabores'
  | '/lab'
  | '/unidades'
  | '/contato'
  | '/sobre'
  | '/collabs';

const ALLOWED_ROUTES: ReadonlySet<AppRoute> = new Set<AppRoute>([
  '/',
  '/sabores',
  '/lab',
  '/unidades',
  '/contato',
  '/sobre',
  '/collabs',
]);

/**
 * Security-hardened route normalizer.
 * Prevents Open Redirects (`//attacker.com`) and arbitrary path injection by enforcing a strict allowlist.
 */
export function normalizeSafeRoute(rawPath: string): AppRoute {
  if (!rawPath || typeof rawPath !== 'string') {
    return '/';
  }
  const clean = rawPath.split('?')[0]?.split('#')[0]?.trim().toLowerCase() ?? '/';
  if (ALLOWED_ROUTES.has(clean as AppRoute)) {
    return clean as AppRoute;
  }
  return '/';
}

interface RouterContextValue {
  /** The route last navigated to (URL, SEO). */
  readonly currentRoute: AppRoute;
  /** The route whose section is on screen right now (what the menus highlight). */
  readonly activeRoute: AppRoute;
  /** Increments on every navigate(), even to the current route, so the page scrolls again. */
  readonly navCount: number;
  readonly navigate: (to: AppRoute) => void;
}

const RouterContext = createContext<RouterContextValue | null>(null);

export function RouterProvider({
  initialRoute,
  children,
}: {
  readonly initialRoute?: AppRoute;
  readonly children: React.ReactNode;
}) {
  const [currentRoute, setCurrentRoute] = useState<AppRoute>(() =>
    initialRoute ? normalizeSafeRoute(initialRoute) : normalizeSafeRoute(window.location.pathname)
  );

  useEffect(() => {
    const handlePopState = () => {
      setCurrentRoute(normalizeSafeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    applyRouteSeo(currentRoute);
  }, [currentRoute]);

  const [navCount, setNavCount] = useState(0);
  const [activeRoute, setActiveRoute] = useState<AppRoute>(currentRoute);

  // One page: navigating only changes the URL and asks the page to scroll to the section.
  const navigate = useCallback((to: AppRoute) => {
    const safeTarget = normalizeSafeRoute(to);
    if (typeof window !== 'undefined') {
      try {
        if (window.location.pathname !== safeTarget) window.history.pushState(null, '', safeTarget);
      } catch {
        // Ignore pushState restrictions in sandboxed/test environments
      }
    }
    setCurrentRoute(safeTarget);
    setNavCount((n) => n + 1);
  }, []);

  // Scroll spy: which section is on the reading line.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const tops: Record<string, number> = {};
      for (const section of SECTIONS) {
        const el = section.id ? document.getElementById(section.id) : null;
        if (el && section.id) tops[section.id] = el.getBoundingClientRect().top;
      }
      setActiveRoute(activeRouteFromTops(tops, window.innerHeight));
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    schedule();
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  const value = useMemo(
    () => ({ currentRoute, activeRoute, navCount, navigate }),
    [currentRoute, activeRoute, navCount, navigate]
  );

  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>;
}

export function useRouter(): RouterContextValue {
  const context = useContext(RouterContext);
  if (!context) {
    throw new Error('useRouter must be used within a RouterProvider');
  }
  return context;
}

export interface AppLinkProps
  extends Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  readonly to: AppRoute;
  readonly children: React.ReactNode;
}

export function AppLink({ to, onClick, children, ...rest }: AppLinkProps) {
  const { navigate } = useRouter();
  const safeTarget = normalizeSafeRoute(to);

  const handleClick = (event: React.MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.altKey ||
      event.ctrlKey ||
      event.shiftKey
    ) {
      return;
    }
    event.preventDefault();
    onClick?.(event);
    navigate(safeTarget);
  };

  return (
    <a href={safeTarget} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}

