import { useEffect, useState } from 'react';
import { beginWarmup, finishWarmup, holdOpening, onWarmupProgress } from '@/app/warmup';
import { preloadLab } from '@/features/lab/experience/loadLab';

/** The name has time to be read, even when everything is already cached. */
const MIN_MS = 1200;
/** Never longer than this, whatever is still loading (a slow network, a stuck image). */
const CAP_MS = 10000;
/** Once per page load: coming back to the home from the Lab does not lower it again. */
let shownThisLoad = false;

function shouldOpen(): boolean {
  if (typeof window === 'undefined' || shownThisLoad) return false;
  return !(
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** The photo downloaded and decoded (or given up on): `decode()` where there is one, else `load`. */
function whenDecoded(img: HTMLImageElement): Promise<unknown> {
  if (typeof img.decode === 'function') return img.decode();
  if (img.complete) return Promise.resolve();
  return new Promise((resolve) => {
    img.addEventListener('load', resolve, { once: true });
    img.addEventListener('error', resolve, { once: true });
  });
}

const SCROLL_KEYS = new Set([' ', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End']);

/**
 * The house opens: the ochre awning covers the screen with the name of the house while the page
 * prepares everything heavy behind it (the 3D house, its shaders and textures, the Montagem
 * shader, every photograph, the Lab's code; see `warmup.ts`), then rolls up and the hero rises
 * from under it. Longer than a plain splash, so that nothing stutters afterwards.
 */
export function Opening() {
  const [open] = useState(() => {
    const show = shouldOpen();
    if (show) {
      shownThisLoad = true;
      beginWarmup();
    }
    return show;
  });
  const [phase, setPhase] = useState<'loading' | 'lifting' | 'gone'>(open ? 'loading' : 'gone');
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.classList.add('has-opening');

    // the page does not scroll away under the awning
    const block = (event: Event) => {
      if (event.cancelable) event.preventDefault();
    };
    const blockKeys = (event: KeyboardEvent) => {
      if (SCROLL_KEYS.has(event.key) && event.cancelable) event.preventDefault();
    };
    window.addEventListener('wheel', block, { passive: false });
    window.addEventListener('touchmove', block, { passive: false });
    window.addEventListener('keydown', blockKeys);
    const unblock = () => {
      window.removeEventListener('wheel', block);
      window.removeEventListener('touchmove', block);
      window.removeEventListener('keydown', blockKeys);
    };

    // the type, every photograph on the page (decoded, not just downloaded) and the Lab's code
    if (document.fonts?.ready) holdOpening(document.fonts.ready);
    for (const img of document.querySelectorAll<HTMLImageElement>('main img')) {
      img.loading = 'eager';
      holdOpening(whenDecoded(img));
    }
    holdOpening(preloadLab());

    const stopProgress = onWarmupProgress(setProgress);
    let cancelled = false;
    const minimum = new Promise((resolve) => window.setTimeout(resolve, MIN_MS));
    void Promise.all([finishWarmup(CAP_MS), minimum]).then(() => {
      if (cancelled) return;
      setProgress(1);
      unblock();
      // the hero title, held still under the awning, rises as it rolls away
      root.classList.remove('has-opening');
      root.classList.add('opening-lift');
      setPhase('lifting');
    });

    return () => {
      cancelled = true;
      unblock();
      stopProgress();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, for the first render
  }, []);

  useEffect(() => {
    if (phase !== 'lifting') return;
    // never let the awning stay, even if the animation event is lost
    const timer = window.setTimeout(() => setPhase('gone'), 1600);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (phase === 'gone') return null;
  return (
    <div
      className={`opening ${phase === 'lifting' ? 'is-lifting' : ''}`.trim()}
      aria-hidden="true"
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && phase === 'lifting') setPhase('gone');
      }}
    >
      <p className="opening-word">
        crema <em>lab</em>
      </p>
      <p className="opening-line">gelato · café · experiências</p>
      <span className="opening-progress">
        <span className="opening-progress-fill" style={{ transform: `scaleX(${progress.toFixed(3)})` }} />
      </span>
    </div>
  );
}
