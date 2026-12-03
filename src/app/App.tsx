import { Suspense, lazy, useLayoutEffect, useState } from 'react';
import { ErrorBoundary } from './ErrorBoundary';
import { RouterProvider, useRouter, type AppRoute } from './router';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { MobileDock } from '@/components/layout/MobileDock';
import { FlavorModal } from '@/components/ui/FlavorModal';
import { OrderDrawerModal } from '@/components/ui/OrderDrawerModal';
import { HomePage } from '@/features/home/HomePage';
import type { FlavorItem } from '@/domain/types';

const FlavorsPage = lazy(() =>
  import('@/features/flavors/FlavorsPage').then((m) => ({ default: m.FlavorsPage }))
);
const LabPage = lazy(() =>
  import('@/features/lab/LabPage').then((m) => ({ default: m.LabPage }))
);
const LocationsPage = lazy(() =>
  import('@/features/locations/LocationsPage').then((m) => ({ default: m.LocationsPage }))
);
const ContactPage = lazy(() =>
  import('@/features/contact/ContactPage').then((m) => ({ default: m.ContactPage }))
);
const AboutPage = lazy(() =>
  import('@/features/about/AboutAndBlogPage').then((m) => ({ default: m.AboutPage }))
);

/** Blocks that softly fade up once they scroll into view. */
const REVEAL_SELECTORS = [
  // Home (the story acts reveal through DisplayTitle and the active-act fade)
  '.where-card',
  '.collab-teaser-inner',
  '.ig-strip-head',
  '.ig-strip-grid',
  // Sabores
  '.flavors-filter-bar',
  '.seasonal-banner-inner',
  // Lab
  '.lab-protocol-bar',
  '.lab-presets-strip',
  '.lab-station-card',
  '.lab-chamber-panel',
  // Unidades
  '.units-section-heading',
  '.unit-card',
  '.experience-strip-block',
  '.events-map-copy',
  '.events-map-visual',
  // Sobre (each column fades in on its own, so text and picture arrive one after the other)
  '.about-chapter-copy',
  '.about-collage-stage',
  '.about-brescia-visual',
  '.about-curitiba-arch-wrap',
  '.about-philosophy-left',
  '.about-cta-blob-card',
  // Contato
  '.contact-form-card',
  '.contact-sidebar',
  '.contact-cart-arch',
  '.contact-events-copy-col',
  '.contact-faq-card',
].join(',');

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
    const observer = scrollDriven ? null : new IntersectionObserver(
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
      if (scrollDriven) {
        el.classList.add('reveal-sd');
        return;
      }
      el.style.setProperty('--reveal-delay', `${Math.min(getSiblingIndex(el), 5) * 90}ms`);
      el.classList.add('reveal');
      observer?.observe(el);
    };

    const registerWithin = (scope: HTMLElement) => {
      if (scope.matches(REVEAL_SELECTORS)) register(scope);
      scope.querySelectorAll<HTMLElement>(REVEAL_SELECTORS).forEach(register);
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
        el.classList.remove('reveal', 'reveal-sd', 'is-visible');
        el.style.removeProperty('--reveal-delay');
      }
    };
  }, [routeKey]);
}

function PageRouteFallback() {
  return (
    <div className="page-route-fallback" role="status" aria-live="polite">
      <span className="page-route-fallback-dot" aria-hidden="true" />
      <span>Carregando…</span>
    </div>
  );
}

function AppRoutes({
  onSelectFlavor,
}: {
  readonly onSelectFlavor: (flavor: FlavorItem) => void;
}) {
  const { currentRoute } = useRouter();
  useScrollReveal(currentRoute);

  let page: React.ReactNode;
  switch (currentRoute) {
    case '/':
      page = <HomePage onSelectFlavor={onSelectFlavor} />;
      break;
    case '/sabores':
      page = <FlavorsPage onSelectFlavor={onSelectFlavor} />;
      break;
    case '/lab':
      page = <LabPage />;
      break;
    case '/unidades':
      page = <LocationsPage />;
      break;
    case '/contato':
      page = <ContactPage />;
      break;
    case '/sobre':
      page = <AboutPage />;
      break;
  }

  // The fade lives inside the Suspense boundary so it plays when the page actually appears,
  // not while a lazy chunk is still downloading behind the "Carregando…" fallback.
  return (
    <div key={currentRoute}>
      <Suspense fallback={<PageRouteFallback />}>
        <div className="page-fade">{page}</div>
      </Suspense>
    </div>
  );
}

export function App({ initialRoute }: { readonly initialRoute?: AppRoute }) {
  const [selectedFlavor, setSelectedFlavor] = useState<FlavorItem | null>(null);
  const [orderModalOpen, setOrderModalOpen] = useState(false);

  return (
    <ErrorBoundary>
      <RouterProvider initialRoute={initialRoute}>
        <div className="app-shell">
          <Header onOpenOrderModal={() => setOrderModalOpen(true)} />
          <main id="main-content" className="app-main">
            <AppRoutes onSelectFlavor={setSelectedFlavor} />
          </main>
          <Footer />
          <MobileDock onOpenOrderModal={() => setOrderModalOpen(true)} />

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
