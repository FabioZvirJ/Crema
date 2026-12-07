import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Menu, X } from 'lucide-react';
import { AppLink, useRouter, type AppRoute } from '@/app/router';
import { BRAND_CONFIG } from '@/config/brand';
import { CURITIBA_UNITS } from '@/domain/locations';
import { TickRule } from '@/components/brand';
import { SoundToggle } from '@/components/ui/SoundToggle';
import { CremaMonogramBadge, CremaWordmark } from '@/components/visuals/BrandLogo';
import { localTime, networkStatus } from '@/domain/hours';
import { useNow } from '@/features/landing/hooks';

interface HeaderProps {
  readonly onOpenOrderModal: () => void;
}

export const NAV_ITEMS: ReadonlyArray<{ readonly label: string; readonly to: AppRoute }> =
  Object.freeze([
    { label: 'home', to: '/' },
    { label: 'sobre', to: '/sobre' },
    { label: 'sabores', to: '/sabores' },
    { label: 'lab', to: '/lab' },
    { label: 'unidades', to: '/unidades' },
    { label: 'encontros', to: '/collabs' },
    { label: 'contato', to: '/contato' },
  ]);

/** The bar keeps five places (the logo is the way home); the menu and the footer list them all. */
const HEADER_ITEMS: ReadonlyArray<{ readonly label: string; readonly to: AppRoute }> = Object.freeze([
  { label: 'sobre', to: '/sobre' },
  { label: 'sabores', to: '/sabores' },
  { label: 'lab', to: '/lab' },
  { label: 'casas', to: '/unidades' },
  { label: 'contato', to: '/contato' },
]);

const MENU_ID = 'site-mobile-menu';

/** "Aberto até 22h" / "Fechado, abre amanhã às 10h": true for the minute you read it. */
function OpenNowPill({ className = '' }: { readonly className?: string }) {
  const status = networkStatus(localTime(useNow()));
  return (
    <AppLink to="/unidades" className={`open-pill ${status.open ? 'is-open' : ''} ${className}`.trim()}>
      <span className="open-pill-dot" aria-hidden="true" />
      <span>{status.label}</span>
    </AppLink>
  );
}

function supportsPopover(): boolean {
  return typeof HTMLElement !== 'undefined' && 'popover' in HTMLElement.prototype;
}

/** Hides the header while scrolling down and brings it back on the way up. */
function useScrollAwareHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [hidden, setHidden] = useState(false);
  const lastScrollY = useRef(0);

  useEffect(() => {
    lastScrollY.current = window.scrollY;
    let ticking = false;

    const update = () => {
      const y = window.scrollY;
      const delta = y - lastScrollY.current;
      setScrolled(y > 12);
      if (y < 80) setHidden(false);
      else if (delta > 6) setHidden(true);
      else if (delta < -6) setHidden(false);
      if (Math.abs(delta) > 6) lastScrollY.current = y;
      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return { scrolled, hidden };
}

/**
 * Full-screen mobile menu. Uses the native popover (top layer, Esc and light dismiss for free)
 * and falls back to a state-driven `hidden` panel where popover is unsupported.
 */
function useMobileMenu() {
  const [native] = useState(supportsPopover);
  const [open, setOpen] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    const panel = panelRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
    if (native && panel?.matches?.(':popover-open')) panel.hidePopover?.();
    setOpen(false);
  }, [native]);

  useEffect(() => {
    const panel = panelRef.current;
    if (!native || !panel) return;
    const onToggle = (event: Event) => {
      setOpen((event as Event & { newState?: string }).newState === 'open');
    };
    panel.addEventListener('toggle', onToggle);
    return () => panel.removeEventListener('toggle', onToggle);
  }, [native]);

  return { native, open, setOpen, close, panelRef };
}

export function Header({ onOpenOrderModal }: HeaderProps) {
  const { activeRoute: currentRoute } = useRouter();
  const { scrolled, hidden } = useScrollAwareHeader();
  const menu = useMobileMenu();
  const isHidden = hidden && !menu.open;

  const toggleProps = menu.native
    ? { popoverTarget: MENU_ID }
    : { onClick: () => menu.setOpen((prev) => !prev) };

  return (
    <header
      className={`site-header ${scrolled ? 'is-scrolled' : ''} ${isHidden ? 'is-hidden' : ''}`}
    >
      <div className="site-container header-inner">
        <AppLink
          to="/"
          className="header-brand"
          aria-label="Crema Lab — Página Inicial"
          onClick={menu.close}
        >
          <span className="header-brand-badge" aria-hidden="true">
            <CremaMonogramBadge className="header-brand-badge-svg" />
          </span>
          <span className="header-brand-text">
            <CremaWordmark className="header-brand-wordmark" />
            <span className="header-brand-sub">{BRAND_CONFIG.tagline}</span>
          </span>
        </AppLink>

        <nav className="header-nav" aria-label="Navegação Principal">
          {HEADER_ITEMS.map((item) => {
            const isActive = currentRoute === item.to;
            return (
              <AppLink
                key={item.to}
                to={item.to}
                className={`header-nav-link ${isActive ? 'is-active' : ''}`}
                aria-current={isActive ? 'page' : undefined}
              >
                {item.label}
              </AppLink>
            );
          })}
        </nav>

        <div className="header-actions">
          <OpenNowPill className="header-open-pill" />
          <SoundToggle className="header-sound-toggle" />
          <button type="button" onClick={onOpenOrderModal} className="btn-coral header-cta">
            <span>PEÇA AGORA</span>
            <ArrowRight size={13} aria-hidden="true" />
          </button>

          <button
            type="button"
            className="header-menu-toggle"
            aria-expanded={menu.open}
            aria-controls={MENU_ID}
            aria-label={menu.open ? 'Fechar menu' : 'Abrir menu'}
            {...toggleProps}
          >
            {menu.open ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
      <TickRule variant="ruler" className="header-rule" />

      <div
        id={MENU_ID}
        ref={menu.panelRef}
        className="mobile-menu"
        {...(menu.native ? { popover: 'auto' as const } : { hidden: !menu.open })}
        aria-label="Menu"
      >
        <div className="mobile-menu-top">
          <CremaWordmark className="mobile-menu-wordmark" />
          <button type="button" className="header-menu-toggle" onClick={menu.close} aria-label="Fechar menu">
            <X size={20} />
          </button>
        </div>
        <TickRule />
        <nav className="mobile-menu-nav" aria-label="Menu Mobile">
          {NAV_ITEMS.map((item, index) => (
            <AppLink
              key={item.to}
              to={item.to}
              className={`mobile-menu-link ${currentRoute === item.to ? 'is-active' : ''}`}
              aria-current={currentRoute === item.to ? 'page' : undefined}
              onClick={menu.close}
            >
              <span className="mobile-menu-num" aria-hidden="true">
                {String(index + 1).padStart(2, '0')}
              </span>
              {item.label}
            </AppLink>
          ))}
        </nav>
        <TickRule />
        <OpenNowPill className="mobile-menu-open-pill" />
        <ul className="mobile-menu-units">
          {CURITIBA_UNITS.map((unit) => (
            <li key={unit.id}>
              <strong>{unit.name}</strong>
              <span>{unit.hoursPrimary}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="btn-coral mobile-menu-cta"
          onClick={() => {
            menu.close();
            onOpenOrderModal();
          }}
        >
          <span>PEÇA AGORA</span>
          <ArrowRight size={14} aria-hidden="true" />
        </button>
      </div>
    </header>
  );
}
