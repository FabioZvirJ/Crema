import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { RouterProvider, useRouter, type AppRoute } from './router';
import { sectionIdForRoute } from './sections';
import { jumpWithTransition } from './viewTransition';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { MobileDock } from '@/components/layout/MobileDock';
import { Opening } from '@/components/layout/Opening';
import { FlavorModal } from '@/components/ui/FlavorModal';
import { OrderDrawerModal } from '@/components/ui/OrderDrawerModal';
import { LandingPage } from '@/features/landing/LandingPage';
import type { FlavorItem } from '@/domain/types';
import { loadedLab, preloadLab } from '@/features/lab/experience/loadLab';

const LazyLab = lazy(() => preloadLab().then((m) => ({ default: m.LabExperience })));

/** Blocks that softly fade up once they scroll into view. */
const REVEAL_SELECTORS = [
  // Sobre
  '.sobre-figure',
  '.sobre-text > p',
  '.sobre-quote',
  '.sobre-fact',
  // Porta do Lab
  '.lab-door-copy > p',
  '.lab-door-arch',
  // Horários & Unidades
  '.horarios-house',
  // Encontros
  '.encontros-copy',
  '.encontros-card',
  // Contato
  '.contact-intro',
  '.contact-form-card',
].join(',');

const TITLE_FALLBACK_SELECTOR = '.display-title--reveal-scroll';

function getSiblingIndex(el: Element): number {
  let index = 0;
  let prev = el.previousElementSibling;
  while (prev) {
    index += 1;
    prev = prev.previousElementSibling;
  }
  return index;
}

/**
 * Fades blocks in as they scroll into view.
 *
 * Pages are lazy-loaded, so on a first visit their markup does not exist yet when the route
 * changes: a MutationObserver registers it as soon as it is mounted (a one-off query would
 * miss it and the page would just pop in with no animation).
 */
function supportsScrollDrivenReveal(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('animation-timeline: view()')
  );
}

function useScrollReveal(routeKey: string) {
  useLayoutEffect(() => {
    const root = document.getElementById('main-content');
    if (!root) return;

    // Browsers with scroll-driven animations do it all in CSS (`.reveal-sd`, styles/brand):
    // no observer callbacks on the main thread, and scrolling back up reverses the reveal.
    const scrollDriven = supportsScrollDrivenReveal();
    if (!scrollDriven && typeof IntersectionObserver === 'undefined') return;

    const registered = new Set<HTMLElement>();
    const observer = scrollDriven
      ? null
      : new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) {
                entry.target.classList.add('is-visible');
                observer?.unobserve(entry.target);
              }
            }
          },
          { threshold: 0.12, rootMargin: '0px 0px -6% 0px' },
        );

    const register = (el: HTMLElement) => {
      if (registered.has(el)) return;
      registered.add(el);
      const stagger = Math.min(getSiblingIndex(el), 5);
      el.style.setProperty('--stagger', String(stagger));
      if (scrollDriven) {
        el.classList.add('reveal-sd');
        return;
      }
      el.style.setProperty('--reveal-delay', `${stagger * 85}ms`);
      el.classList.add('reveal');
      observer?.observe(el);
    };

    const registerTitleFallback = (el: HTMLElement) => {
      if (scrollDriven || registered.has(el)) return;
      registered.add(el);
      el.classList.add('reveal-title');
      observer?.observe(el);
    };

    const registerWithin = (scope: HTMLElement) => {
      if (scope.matches(REVEAL_SELECTORS)) register(scope);
      scope.querySelectorAll<HTMLElement>(REVEAL_SELECTORS).forEach(register);
      if (!scrollDriven) {
        if (scope.matches(TITLE_FALLBACK_SELECTOR)) registerTitleFallback(scope);
        scope.querySelectorAll<HTMLElement>(TITLE_FALLBACK_SELECTOR).forEach(registerTitleFallback);
      }
    };

    registerWithin(root);
    const mutations = new MutationObserver((records) => {
      for (const record of records) {
        record.addedNodes.forEach((node) => {
          if (node instanceof HTMLElement) registerWithin(node);
        });
      }
    });
    mutations.observe(root, { childList: true, subtree: true });

    return () => {
      mutations.disconnect();
      observer?.disconnect();
      for (const el of registered) {
        el.classList.remove('reveal', 'reveal-sd', 'reveal-title', 'is-visible');
        el.style.removeProperty('--reveal-delay');
        el.style.removeProperty('--stagger');
      }
    };
  }, [routeKey]);
}

/** Scrolls to the section of the current route whenever the visitor navigates. */
function useScrollToSection() {
  const { currentRoute, navCount } = useRouter();
  const first = useRef(true);

  useEffect(() => {
    const isFirst = first.current;
    first.current = false;
    const id = sectionIdForRoute(currentRoute);
    // Landing on "/" means the top: nothing to do.
    if (isFirst && currentRoute === '/') return;

    const reduced =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const go = () => {
      const target = id ? document.getElementById(id) : null;
      const behavior: ScrollBehavior = reduced || isFirst ? 'auto' : 'smooth';
      // more than a couple of screens away (across the 3D walk): a cut, not a long scroll
      const distance = target ? Math.abs(target.getBoundingClientRect().top) : window.scrollY;
      const instant = () => {
        if (target) target.scrollIntoView({ behavior: 'auto', block: 'start' });
        else window.scrollTo({ top: 0, behavior: 'auto' });
      };
      if (!isFirst && !reduced && distance > window.innerHeight * 2.5 && jumpWithTransition(instant)) return;
      try {
        if (target) target.scrollIntoView({ behavior, block: 'start' });
        else window.scrollTo({ top: 0, behavior });
      } catch {
        // Ignore in test environments
      }
    };
    // A deep link (e.g. /lab) waits a moment for the page to lay out before scrolling.
    const timer = window.setTimeout(go, isFirst ? 160 : 0);
    return () => window.clearTimeout(timer);
  }, [currentRoute, navCount]);
}

function AppRoutes({
  onSelectFlavor,
}: {
  readonly onSelectFlavor: (flavor: FlavorItem) => void;
}) {
  useScrollReveal('landing');
  useScrollToSection();
  return <LandingPage onSelectFlavor={onSelectFlavor} />;
}

/** The Lab is a room of its own: full screen, without the site's header and footer. */
function Shell({
  onOpenOrderModal,
  onSelectFlavor,
}: {
  readonly onOpenOrderModal: () => void;
  readonly onSelectFlavor: (flavor: FlavorItem) => void;
}) {
  const { currentRoute } = useRouter();
  if (currentRoute === '/lab') {
    // already loaded (the door preloads it): render at once, so the door can morph into it
    const Lab = loadedLab()?.LabExperience;
    if (Lab) {
      return (
        <main id="main-content" className="app-main app-main--lab">
          <Lab />
        </main>
      );
    }
    return (
      <main id="main-content" className="app-main app-main--lab">
        <Suspense
          fallback={
            <div className="lab-xp-boot" role="status">
              Abrindo o laboratório…
            </div>
          }
        >
          <LazyLab />
        </Suspense>
      </main>
    );
  }
  return (
    <>
      {currentRoute === '/' ? <Opening /> : null}
      <Header onOpenOrderModal={onOpenOrderModal} />
      <main id="main-content" className="app-main">
        <AppRoutes onSelectFlavor={onSelectFlavor} />
      </main>
      <Footer />
      <MobileDock onOpenOrderModal={onOpenOrderModal} />
    </>
  );
}

export function App({ initialRoute }: { readonly initialRoute?: AppRoute }) {
  const [selectedFlavor, setSelectedFlavor] = useState<FlavorItem | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);

  return (
    <ErrorBoundary>
      <RouterProvider initialRoute={initialRoute}>
        <div className="app-shell">
          <Shell onOpenOrderModal={() => setOrderModalOpen(true)} onSelectFlavor={setSelectedFlavor} />

          <FlavorModal
            flavor={selectedFlavor}
            onClose={() => setSelectedFlavor(null)}
          />
          <OrderDrawerModal
            isOpen={orderModalOpen}
            onClose={() => setOrderModalOpen(false)}
          />
        </div>
      </RouterProvider>
    </ErrorBoundary>
  );
}
