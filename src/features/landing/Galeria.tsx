import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { Plus } from 'lucide-react';
import { AppLink } from '@/app/router';
import { FLAVOR_PHOTO_TRANSITION, morphInto } from '@/app/viewTransition';
import { DisplayTitle } from '@/components/brand';
import { FlavorScoop } from '@/components/visuals/FlavorScoop';
import { FLAVORS_CATALOG } from '@/domain/flavors';
import type { FlavorItem } from '@/domain/types';
import { useMediaQuery, useNearViewport, usePrefersReducedMotion, useScrollProgress } from './hooks';

const CARD_COUNT = 8;
const DRAG_THRESHOLD_PX = 6;

const CATEGORY_LABEL: Readonly<Record<FlavorItem['category'], string>> = Object.freeze({
  gelatos: 'Gelato',
  sorbets: 'Sorbet',
  especiais: 'Especial do Lab',
  cafes: 'Café',
});

/**
 * The vitrine as a gallery you move through by scrolling — or by grabbing and dragging with the mouse.
 * Cards respond with a viscous velocity lean (never bouncy) and morph their Batel arch into FlavorModal.
 */
export function Galeria({ onSelectFlavor }: { readonly onSelectFlavor: (flavor: FlavorItem) => void }) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLUListElement>(null);
  const artRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [travel, setTravel] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [pillVisible, setPillVisible] = useState(false);

  const reduced = usePrefersReducedMotion();
  const narrow = useMediaQuery('(max-width: 760px)');
  const native = reduced || narrow;
  const inView = useNearViewport(sectionRef, '-14% 0px');

  // Viscous velocity damper state (no spring overshoot)
  const prevProgressRef = useRef<number | null>(null);
  const leanTargetRef = useRef(0);
  const leanCurrentRef = useRef(0);
  const leanRafRef = useRef<number | null>(null);

  // Mouse drag state
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    lastX: number;
  } | null>(null);
  const didDragRef = useRef(false);
  const pillRafRef = useRef<number | null>(null);

  const flavors = useMemo(() => FLAVORS_CATALOG.filter((f) => f.onMenu).slice(0, CARD_COUNT), []);

  // Measure horizontal travel distance
  useEffect(() => {
    if (native) return;
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;
    const measure = () => setTravel(Math.max(0, track.scrollWidth - viewport.clientWidth));
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(track);
    return () => observer.disconnect();
  }, [native]);

  useEffect(() => {
    return () => {
      if (leanRafRef.current !== null) window.cancelAnimationFrame(leanRafRef.current);
      if (pillRafRef.current !== null) window.cancelAnimationFrame(pillRafRef.current);
    };
  }, []);

  const startLeanLoop = () => {
    if (leanRafRef.current !== null) return;
    const step = () => {
      // Exponential viscous decay toward target, while target itself relaxes to 0
      leanTargetRef.current *= 0.84;
      leanCurrentRef.current += (leanTargetRef.current - leanCurrentRef.current) * 0.22;
      if (trackRef.current) {
        trackRef.current.style.setProperty('--vel-lean', `${leanCurrentRef.current.toFixed(3)}deg`);
      }
      if (Math.abs(leanCurrentRef.current) > 0.015 || Math.abs(leanTargetRef.current) > 0.015) {
        leanRafRef.current = window.requestAnimationFrame(step);
      } else {
        leanCurrentRef.current = 0;
        leanTargetRef.current = 0;
        leanRafRef.current = null;
        trackRef.current?.style.setProperty('--vel-lean', '0deg');
      }
    };
    leanRafRef.current = window.requestAnimationFrame(step);
  };

  useScrollProgress(
    sectionRef,
    (p) => {
      if (trackRef.current) {
        trackRef.current.style.transform = `translate3d(${(-p * travel).toFixed(1)}px,0,0)`;
      }
      sectionRef.current?.style.setProperty('--gal-progress', p.toFixed(4));

      if (!reduced) {
        const prev = prevProgressRef.current;
        prevProgressRef.current = p;
        if (prev !== null) {
          const deltaPx = (p - prev) * travel;
          const clamped = Math.max(-2.1, Math.min(2.1, -deltaPx * 0.042));
          leanTargetRef.current = clamped;
          startLeanLoop();
        }
      }
    },
    !native
  );

  useEffect(() => {
    if (native && trackRef.current) {
      trackRef.current.style.transform = '';
      trackRef.current.style.removeProperty('--vel-lean');
    }
  }, [native]);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    didDragRef.current = false;
    dragStateRef.current = {
      active: false,
      pointerId: event.pointerId,
      startX: event.clientX,
      lastX: event.clientX,
    };
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const viewport = viewportRef.current;
    if (viewport && event.pointerType === 'mouse' && !reduced) {
      const overLink = (event.target as HTMLElement | null)?.closest('.galeria-end-circle');
      setPillVisible(!overLink);
      const rect = viewport.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (pillRafRef.current === null) {
        pillRafRef.current = window.requestAnimationFrame(() => {
          pillRafRef.current = null;
          viewport.style.setProperty('--pill-x', `${x.toFixed(0)}px`);
          viewport.style.setProperty('--pill-y', `${y.toFixed(0)}px`);
        });
      }
    }

    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const totalDx = event.clientX - drag.startX;
    if (!drag.active && Math.abs(totalDx) > DRAG_THRESHOLD_PX) {
      drag.active = true;
      didDragRef.current = true;
      setDragging(true);
      viewport?.setPointerCapture?.(event.pointerId);
    }

    if (!drag.active) return;
    const dx = event.clientX - drag.lastX;
    drag.lastX = event.clientX;

    if (!native) {
      window.scrollBy({ top: -dx * 1.15, behavior: 'instant' as ScrollBehavior });
    } else if (viewport) {
      viewport.scrollLeft -= dx;
    }
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (drag.active) {
      viewportRef.current?.releasePointerCapture?.(event.pointerId);
      // Clear didDrag on next tick after any synthetic click event has fired
      window.setTimeout(() => {
        didDragRef.current = false;
      }, 0);
    }
    dragStateRef.current = null;
    setDragging(false);
  };

  const handlePointerLeave = (event: PointerEvent<HTMLDivElement>) => {
    setPillVisible(false);
    endDrag(event);
  };

  const handleOpenFlavor = (flavor: FlavorItem) => {
    if (didDragRef.current) {
      didDragRef.current = false;
      return;
    }
    const sourceEl = artRefs.current.get(flavor.id) ?? null;
    morphInto(sourceEl, FLAVOR_PHOTO_TRANSITION, () => onSelectFlavor(flavor));
  };

  return (
    <div
      ref={sectionRef}
      role="region"
      className={`galeria ${native ? 'is-native' : ''} ${inView ? 'is-inview' : ''} ${dragging ? 'is-dragging' : ''}`.trim()}
      style={native ? undefined : ({ '--travel': `${travel}px` } as React.CSSProperties)}
      aria-labelledby="galeria-title"
    >
      <div className="galeria-sticky">
        <header className="site-container galeria-head">
          <div className="galeria-head-top">
            <p className="galeria-eyebrow">Os sabores</p>
            <p className="galeria-hint" aria-hidden="true">
              Arraste ou role pela vitrine · {flavors.length} receitas hoje
            </p>
          </div>
          <DisplayTitle
            id="galeria-title"
            size="l"
            reveal="inview"
            className="display-title--caps"
            lines={['O que está na vitrine']}
          />
          {!native ? (
            <div className="galeria-progress" aria-hidden="true">
              <span className="galeria-progress-bar" />
            </div>
          ) : null}
        </header>

        <div
          ref={viewportRef}
          className="galeria-viewport"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onPointerLeave={handlePointerLeave}
        >
          <span
            className={`galeria-drag-pill ${pillVisible ? 'is-visible' : ''} ${dragging ? 'is-active' : ''}`.trim()}
            aria-hidden="true"
          >
            {dragging ? 'Arrastando' : 'Arraste'}
          </span>

          <ul ref={trackRef} className="galeria-track">
            {flavors.map((flavor, index) => (
              <li
                key={flavor.id}
                className="galeria-card"
                data-motif={flavor.motif}
                style={
                  {
                    '--tilt': `${index % 2 === 0 ? -1.4 : 1.3}deg`,
                    '--drop': `${index % 2 === 0 ? 0 : 1.8}rem`,
                  } as React.CSSProperties
                }
              >
                <span className="galeria-num" aria-hidden="true">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <div className="galeria-card-art">
                  <div
                    ref={(el) => {
                      if (el) artRefs.current.set(flavor.id, el);
                      else artRefs.current.delete(flavor.id);
                    }}
                    className="galeria-arch-niche"
                  >
                    <FlavorScoop flavor={flavor} className="galeria-scoop" />
                  </div>
                </div>
                <div className="galeria-card-body">
                  <p className="galeria-card-cat">{CATEGORY_LABEL[flavor.category]}</p>
                  <h3 className="galeria-card-name">{flavor.name}</h3>
                  <p className="galeria-card-desc">{flavor.description}</p>
                </div>
                <button
                  type="button"
                  className="galeria-card-open"
                  onClick={() => handleOpenFlavor(flavor)}
                  aria-label={`Ver detalhes de ${flavor.name}`}
                >
                  <Plus size={14} strokeWidth={2.2} aria-hidden="true" />
                </button>
              </li>
            ))}
            <li className="galeria-end">
              <AppLink to="/unidades" className="galeria-end-circle">
                <span className="galeria-end-title">Ver as casas</span>
                <span className="galeria-end-sub">Os sazonais mudam com a estação.</span>
              </AppLink>
            </li>
          </ul>
        </div>
      </div>
    </div>
  );
}
