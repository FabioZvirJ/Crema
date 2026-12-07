import { useEffect, useState } from 'react';

const SEEN_KEY = 'crema:opened';

function shouldOpen(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    if (window.sessionStorage.getItem(SEEN_KEY)) return false;
  } catch {
    // storage blocked: just show it
  }
  return !(
    typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * The house opens: on the first visit of a session the ochre awning covers the screen with the
 * name of the house, then rolls up and the hero rises from under it. About a second, once.
 */
export function Opening() {
  const [open, setOpen] = useState(shouldOpen);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    root.classList.add('has-opening');
    try {
      window.sessionStorage.setItem(SEEN_KEY, '1');
    } catch {
      // ignore
    }
    // never let the curtain stay down, even if the animation event is lost
    // (the class stays: removing it would re-time the hero title halfway through its rise)
    const timer = window.setTimeout(() => setOpen(false), 2200);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, for the first render
  }, []);

  if (!open) return null;
  return (
    <div
      className="opening"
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
