import { useEffect, useRef, useState, type RefObject } from 'react';

function subscribeQuery(query: string, onChange: (matches: boolean) => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => undefined;
  const list = window.matchMedia(query);
  const handler = () => onChange(list.matches);
  list.addEventListener?.('change', handler);
  return () => list.removeEventListener?.('change', handler);
}

export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia(query).matches
  );
  useEffect(() => subscribeQuery(query, setMatches), [query]);
  return matches;
}

export function usePrefersReducedMotion(): boolean {
  return useMediaQuery('(prefers-reduced-motion: reduce)');
}

/**
 * Reports how far a tall section has been scrolled: 0 when its top reaches the top of the
 * viewport, 1 when its bottom reaches the bottom (the span a `position: sticky` child is
 * pinned for). Calls back at most once per frame and never re-renders by itself.
 */
export function useScrollProgress(
  ref: RefObject<HTMLElement | null>,
  onProgress: (progress: number) => void,
  enabled = true
): void {
  const callback = useRef(onProgress);
  callback.current = onProgress;

  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    let frame = 0;
    let last = -1;

    const measure = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      const span = rect.height - window.innerHeight;
      const p = span > 0 ? Math.min(1, Math.max(0, -rect.top / span)) : 0;
      if (Math.abs(p - last) < 0.0004) return;
      last = p;
      callback.current(p);
    };
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(measure);
    };

    measure();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [ref, enabled]);
}

/** True once the element is within `margin` of the viewport (and stays true). */
export function useNearViewport(ref: RefObject<HTMLElement | null>, margin = '100% 0px'): boolean {
  const [near, setNear] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || near) return;
    if (typeof IntersectionObserver === 'undefined') {
      setNear(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setNear(true);
      },
      { rootMargin: margin }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, near, margin]);
  return near;
}

/**
 * Editorial scroll-reveal flag: turns true once the section crosses into the viewport
 * (or immediately if reduced motion is preferred / IntersectionObserver is absent).
 */
export function useReveal(ref: RefObject<HTMLElement | null>, margin = '-8% 0px'): boolean {
  const reduced = usePrefersReducedMotion();
  const near = useNearViewport(ref, margin);
  return reduced || near;
}

/**
 * Subtle vertical parallax for framed photographs: sets `--px-y` (in px) on the element
 * using rAF without triggering React re-renders. Disabled under `prefers-reduced-motion`.
 */
export function useParallax(ref: RefObject<HTMLElement | null>, amplitude = 18): void {
  const reduced = usePrefersReducedMotion();

  useEffect(() => {
    const el = ref.current;
    if (reduced || !el) return;
    let frame = 0;

    const update = () => {
      frame = 0;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight || 1;
      if (rect.bottom < -vh * 0.25 || rect.top > vh * 1.25) return;
      const center = rect.top + rect.height / 2;
      const norm = Math.max(-1, Math.min(1, (center - vh / 2) / (vh / 2 + rect.height / 2)));
      el.style.setProperty('--px-y', `${(norm * amplitude).toFixed(2)}px`);
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [ref, amplitude, reduced]);
}

/** Tracks overall page scroll (0..1) on a CSS custom property for the reading progress bar. */
export function usePageProgress(ref: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let frame = 0;

    const update = () => {
      frame = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
      el.style.setProperty('--page-p', p.toFixed(4));
    };

    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [ref]);
}
