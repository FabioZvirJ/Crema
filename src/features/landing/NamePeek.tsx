import { useEffect, useRef } from 'react';
import { FlavorScoop } from '@/components/visuals/FlavorScoop';
import type { FlavorItem } from '@/domain/types';
import { springTo, type Spring } from '@/features/lab/scene/math';

/** How tightly the portrait follows the pointer: low enough to trail like something thick. */
const FOLLOW = 11;
const MAX_TILT = 9;

/**
 * The arch-shaped portrait that floats above the pointer on the wall of names. It trails with a
 * critically damped spring (never overshoots) and leans against the direction it is pulled.
 * Purely decorative: the name under the pointer is already the accessible content.
 */
export function NamePeek({ flavor, active }: { readonly flavor: FlavorItem | null; readonly active: boolean }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = ref.current;
    const section = box?.parentElement;
    if (!box || !section) return;
    const x: Spring = { x: 0, v: 0 };
    const y: Spring = { x: 0, v: 0 };
    let targetX = 0;
    let targetY = 0;
    let raf = 0;
    let last = 0;
    let placed = false;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      springTo(x, targetX, FOLLOW, dt);
      springTo(y, targetY, FOLLOW, dt);
      const tilt = Math.max(-MAX_TILT, Math.min(MAX_TILT, -x.v * 0.008));
      box.style.transform = `translate3d(${x.x}px, ${y.x}px, 0) rotate(${tilt}deg)`;
      const rest = Math.abs(x.x - targetX) + Math.abs(y.x - targetY) + Math.abs(x.v) + Math.abs(y.v);
      raf = rest > 0.5 ? requestAnimationFrame(frame) : 0;
    };

    const move = (event: PointerEvent) => {
      const rect = section.getBoundingClientRect();
      targetX = event.clientX - rect.left;
      targetY = event.clientY - rect.top;
      if (!placed) {
        // the first time it appears where the pointer is, instead of flying in from a corner
        x.x = targetX;
        y.x = targetY;
        placed = true;
      }
      if (!raf) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    };

    section.addEventListener('pointermove', move);
    return () => {
      section.removeEventListener('pointermove', move);
      cancelAnimationFrame(raf);
    };
  }, []);

  return (
    <div
      ref={ref}
      className={`names-peek ${active && flavor ? 'is-on' : ''}`.trim()}
      aria-hidden="true"
    >
      {flavor ? (
        <div className="names-peek-card">
          <FlavorScoop key={flavor.id} flavor={flavor} className="names-peek-art" />
        </div>
      ) : null}
    </div>
  );
}
