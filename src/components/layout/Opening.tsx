import { useEffect, useState } from 'react';

const SEEN_KEY = 'crema:opened';
/** The awning opens on a first visit, and again only after a month away. */
const REMEMBER_MS = 30 * 24 * 60 * 60 * 1000;

function seenRecently(): boolean {
  try {
    const at = Number(window.localStorage.getItem(SEEN_KEY));
    return Number.isFinite(at) && at > 0 && Date.now() - at < REMEMBER_MS;
  } catch {
    // storage blocked: just show it
    return false;
  }
}

function shouldOpen(): boolean {
  if (typeof window === 'undefined') return false;
  if (seenRecently()) return false;
  return !(
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** Anything that says "let me in": a click, a key, the wheel or a touch. */
const SKIP_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

/**
 * The house opens: on a first visit the ochre awning covers the screen with the name of the house,
 * then rolls up and the hero rises from under it. About a second and a half, and any click, key or
 * scroll lifts it at once.
 */
export function Opening() {
  const [open, setOpen] = useState(shouldOpen);
  const [skipped, setSkipped] = useState(false);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.classList.add('has-opening');
    try {
      window.localStorage.setItem(SEEN_KEY, String(Date.now()));
    } catch {
      // ignore
    }
    const skip = () => {
      setSkipped(true);
      // the title no longer waits for the awning (it rises on its own timing, already under way)
      root.classList.remove('has-opening');
    };
    for (const type of SKIP_EVENTS) window.addEventListener(type, skip, { once: true, passive: true });
    // never let the curtain stay down, even if the animation event is lost
    // (the class stays: removing it would re-time the hero title halfway through its rise)
    const timer = window.setTimeout(() => setOpen(false), 2200);
    return () => {
      window.clearTimeout(timer);
      for (const type of SKIP_EVENTS) window.removeEventListener(type, skip);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, for the first render
  }, []);

  if (!open) return null;
  return (
    <div
      className={`opening ${skipped ? 'is-skipped' : ''}`.trim()}
      aria-hidden="true"
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget) setOpen(false);
      }}
    >
      <p className="opening-word">
        crema <em>lab</em>
      </p>
      <p className="opening-line">gelato · café · experiências</p>
    </div>
  );
}
