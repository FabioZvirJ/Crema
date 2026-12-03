import { useCallback, useEffect, useRef, useState } from 'react';

/** Where the eye reads, as a fraction of the viewport height from the top. On narrow screens
 * the gelato stage is pinned over the top half, so the text is read lower down. */
function readingLine(): number {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return 0.45;
  return window.matchMedia('(max-width: 960px)').matches ? 0.7 : 0.45;
}

/**
 * Tracks which act sits on the reading line (a thin band across the viewport).
 * Between acts the last one stays active, so the gelato never flickers while scrolling through
 * a gap. Without IntersectionObserver (old browsers, tests) the first act stays active.
 */
export function useActiveAct(count: number) {
  const [activeIndex, setActiveIndex] = useState(0);
  const elements = useRef<Array<HTMLElement | null>>([]);

  const register = useCallback(
    (index: number) => (el: HTMLElement | null) => {
      elements.current[index] = el;
    },
    []
  );

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const line = readingLine();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = elements.current.indexOf(entry.target as HTMLElement);
          if (index >= 0) setActiveIndex(index);
        }
      },
      { rootMargin: `-${Math.round(line * 100)}% 0px -${Math.round((1 - line) * 100) - 1}% 0px`, threshold: 0 }
    );
    for (const el of elements.current.slice(0, count)) if (el) observer.observe(el);
    return () => observer.disconnect();
  }, [count]);

  return { activeIndex, setActiveIndex, register };
}
