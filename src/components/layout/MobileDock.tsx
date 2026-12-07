import { FlaskConical, MapPin, ShoppingBag } from 'lucide-react';
import { AppLink, useRouter } from '@/app/router';

interface MobileDockProps {
  readonly onOpenOrderModal: () => void;
}

/**
 * Thumb-reach actions pinned to the bottom of the screen on phones: order, find a store, Lab.
 * Hidden from wider screens, where the header already shows them.
 */
export function MobileDock({ onOpenOrderModal }: MobileDockProps) {
  const { activeRoute: currentRoute } = useRouter();
  return (
    <nav className="mobile-dock" aria-label="Atalhos">
      <AppLink
        to="/unidades"
        className={`mobile-dock-item ${currentRoute === '/unidades' ? 'is-active' : ''}`}
      >
        <MapPin size={18} strokeWidth={1.6} aria-hidden="true" />
        <span>Como chegar</span>
      </AppLink>
      <button type="button" className="mobile-dock-order" onClick={onOpenOrderModal}>
        <ShoppingBag size={18} strokeWidth={1.8} aria-hidden="true" />
        <span>Pedir</span>
      </button>
      <AppLink to="/lab" className={`mobile-dock-item ${currentRoute === '/lab' ? 'is-active' : ''}`}>
        <FlaskConical size={18} strokeWidth={1.6} aria-hidden="true" />
        <span>Lab</span>
      </AppLink>
    </nav>
  );
}
