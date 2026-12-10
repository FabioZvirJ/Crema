import { useEffect, useRef } from 'react';

const REDUCED_QUERY = '(prefers-reduced-motion: reduce)';
const MAGNETIC_SELECTOR = '.btn-coral, .lab-door-cta, .encontros-cta';

/**
 * The "Entrar →" pill that follows the pointer over the Lab door, plus a slight magnetic pull on
 * the primary CTAs (desktop mouse pointers only). Not a global cursor (DESIGN.md rule 10): the
 * native pointer is always visible and the pill only exists over the door.
 */
export function EditorialCursor() {
  const ringRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || window.matchMedia?.(REDUCED_QUERY).matches) return;
    const ring = ringRef.current;
    if (!ring) return;

    let x = -100;
    let y = -100;
    let tx = -100;
    let ty = -100;
    let visible = false;
    let frame = 0;
    let activeMagnet: HTMLElement | null = null;

    const resetMagnet = () => {
      if (!activeMagnet) return;
      activeMagnet.style.setProperty('--mag-x', '0px');
      activeMagnet.style.setProperty('--mag-y', '0px');
      activeMagnet = null;
    };

    let last = 0;
    const tick = (now: number) => {
      frame = 0;
      // a short, frame-rate independent glide (~25 ms): a fixed 0.19 per frame trailed ~80 ms at
      // 60 fps and twice that whenever the 3D house pulled the page under 30 fps, which read as lag
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 1 / 60;
      last = now;
      const follow = 1 - Math.exp(-dt / 0.025);
      x += (tx - x) * follow;
      y += (ty - y) * follow;
      ring.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
      if (Math.abs(tx - x) > 0.15 || Math.abs(ty - y) > 0.15) {
        frame = window.requestAnimationFrame(tick);
      } else {
        last = 0;
      }
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(tick);
    };

    const setMode = (mode: '' | 'portal') => {
      if (ring.dataset.mode !== mode) ring.dataset.mode = mode;
    };

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      tx = event.clientX;
      ty = event.clientY;
      if (!visible) {
        visible = true;
        x = tx;
        y = ty;
        ring.dataset.visible = 'true';
      }

      const target = event.target as HTMLElement | null;
      const magnet = target?.closest<HTMLElement>(MAGNETIC_SELECTOR) ?? null;
      if (magnet !== activeMagnet) resetMagnet();
      if (magnet) {
        activeMagnet = magnet;
        const rect = magnet.getBoundingClientRect();
        const dx = ((event.clientX - (rect.left + rect.width / 2)) / (rect.width / 2)) * 4.5;
        const dy = ((event.clientY - (rect.top + rect.height / 2)) / (rect.height / 2)) * 4.5;
        magnet.style.setProperty('--mag-x', `${dx.toFixed(2)}px`);
        magnet.style.setProperty('--mag-y', `${dy.toFixed(2)}px`);
      }

      // only over the Lab door does the pill show (DESIGN.md rule 10): elsewhere it rests,
      // unseen, on the pointer, so it appears in place instead of flying in from afar
      if (target?.closest('.lab-door-arch')) {
        setMode('portal');
        schedule();
      } else {
        setMode('');
        x = tx;
        y = ty;
      }
    };

    const onLeave = () => {
      visible = false;
      ring.dataset.visible = 'false';
      setMode('');
      resetMagnet();
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    document.addEventListener('pointerleave', onLeave);
    return () => {
      window.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerleave', onLeave);
      if (frame) window.cancelAnimationFrame(frame);
      resetMagnet();
    };
  }, []);

  return (
    <div ref={ringRef} className="editorial-cursor" aria-hidden="true">
      <span className="editorial-cursor-label">Entrar →</span>
    </div>
  );
}
