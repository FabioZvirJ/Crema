import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import { DisplayTitle } from '@/components/brand';
import { FLAVORS_CATALOG } from '@/domain/flavors';
import type { FlavorItem } from '@/domain/types';
import { getFlavorLook } from '@/features/lab/scene/flavorLook';
import { usePrefersReducedMotion, useReveal } from './hooks';
import { NamePeek } from './NamePeek';

/** The floating portrait needs a real pointer and welcomes motion; phones just tap the name. */
const PEEK_QUERY = '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)';

/** Flavor names, as real text: a button each, so screen readers and search engines get them. */
function NameRow({
  flavors,
  onSelect,
  reverse,
}: {
  readonly flavors: ReadonlyArray<FlavorItem>;
  readonly onSelect: (flavor: FlavorItem) => void;
  readonly reverse?: boolean;
}) {
  const names = (interactive: boolean) =>
    flavors.map((flavor) => (
      <li key={flavor.id} className="names-item">
        {interactive ? (
          <button
            type="button"
            className="names-name"
            data-flavor={flavor.id}
            aria-label={`Ver detalhes de ${flavor.name}`}
            onClick={() => onSelect(flavor)}
          >
            {flavor.name.toLowerCase()}
          </button>
        ) : (
          // the repeated run only closes the loop: still clickable with a mouse, silent otherwise
          <button
            type="button"
            className="names-name"
            data-flavor={flavor.id}
            tabIndex={-1}
            onClick={() => onSelect(flavor)}
          >
            {flavor.name.toLowerCase()}
          </button>
        )}
        <i className="names-dot" aria-hidden="true">
          ✱
        </i>
      </li>
    ));
  return (
    <div className={`names-row ${reverse ? 'is-reverse' : ''}`}>
      <ul className="names-run">{names(true)}</ul>
      <ul className="names-run" aria-hidden="true">
        {names(false)}
      </ul>
    </div>
  );
}

/** "Sem cardápio na parede": every name at once, moving. A tap opens the flavor. */
export function NamesWall({ onSelectFlavor }: { readonly onSelectFlavor: (flavor: FlavorItem) => void }) {
  const sectionRef = useRef<HTMLElement>(null);
  const wallRef = useRef<HTMLDivElement>(null);
  const revealed = useReveal(sectionRef, '-8% 0px');
  const reduced = usePrefersReducedMotion();
  const half = Math.ceil(FLAVORS_CATALOG.length / 2);
  const top = FLAVORS_CATALOG.slice(0, half);
  const bottom = FLAVORS_CATALOG.slice(half);
  // the last name hovered stays set while the portrait and the tint fade out
  const [peek, setPeek] = useState<FlavorItem | null>(null);
  const [peeking, setPeeking] = useState(false);

  // Subtle editorial velocity boost: the marquee glides slightly faster while scrolling and settles back to 1x
  useEffect(() => {
    if (reduced || typeof window === 'undefined') return;
    const wall = wallRef.current;
    if (!wall) return;

    let lastY = window.scrollY;
    let boost = 0;
    let frame = 0;

    const applyRate = (rate: number) => {
      const rows = wall.querySelectorAll<HTMLElement>('.names-row');
      for (const row of rows) {
        if (typeof row.getAnimations !== 'function') continue;
        for (const anim of row.getAnimations()) {
          anim.playbackRate = rate;
        }
      }
    };

    const decay = () => {
      frame = 0;
      boost *= 0.9;
      if (boost < 0.02) {
        boost = 0;
        applyRate(1);
        return;
      }
      applyRate(1 + boost);
      frame = window.requestAnimationFrame(decay);
    };

    const onScroll = () => {
      const y = window.scrollY;
      const dy = Math.abs(y - lastY);
      lastY = y;
      const rect = wall.getBoundingClientRect();
      if (rect.bottom < -120 || rect.top > window.innerHeight + 120) return;
      boost = Math.min(1.6, Math.max(boost, dy * 0.035));
      if (boost > 0.02 && !frame) {
        applyRate(1 + boost);
        frame = window.requestAnimationFrame(decay);
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
      applyRate(1);
    };
  }, [reduced]);

  const handleOver = (event: PointerEvent<HTMLDivElement>) => {
    if (!window.matchMedia?.(PEEK_QUERY).matches) return;
    const id = (event.target as HTMLElement).closest<HTMLElement>('[data-flavor]')?.dataset.flavor;
    const flavor = FLAVORS_CATALOG.find((item) => item.id === id);
    if (!flavor) return;
    setPeek(flavor);
    setPeeking(true);
  };
  const handleSelect = (flavor: FlavorItem) => {
    setPeeking(false);
    onSelectFlavor(flavor);
  };

  return (
    <section
      ref={sectionRef}
      id="sabores"
      className={`names has-scallop ${peeking ? 'is-peeking' : ''} ${revealed ? 'is-revealed' : ''}`.trim()}
      aria-labelledby="names-title"
      style={peek ? ({ '--peek-tone': getFlavorLook(peek.id).base } as CSSProperties) : undefined}
    >
      <span className="names-tint" aria-hidden="true" />
      <div className="site-container names-head" data-reveal>
        <p className="names-eyebrow">A carta completa</p>
        <DisplayTitle
          id="names-title"
          size="m"
          reveal="inview"
          lines={[`${FLAVORS_CATALOG.length} sabores,`, <em key="c">nenhuma pressa.</em>]}
        />
      </div>

      <div ref={wallRef} className="names-wall" onPointerOver={handleOver} onPointerLeave={() => setPeeking(false)}>
        <NameRow flavors={top} onSelect={handleSelect} />
        <NameRow flavors={bottom} onSelect={handleSelect} reverse />
      </div>

      <div className="site-container names-foot">
        <p className="names-advice">Escolher faz parte da pausa.</p>
        <p className="names-note">Toque num nome para ver ingredientes e notas da chef.</p>
      </div>

      <NamePeek flavor={peek} active={peeking} />
    </section>
  );
}
