import { useEffect } from 'react';

/** Number of modals currently asking for the lock (they can be open at the same time). */
let activeLocks = 0;
let previous: { overflow: string; paddingRight: string } | null = null;

function lock(): void {
  if (activeLocks === 0) {
    const { body, documentElement } = document;
    previous = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    // Hiding the scrollbar would make the page jump sideways: keep its width.
    const scrollbar = window.innerWidth - documentElement.clientWidth;
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    body.style.overflow = 'hidden';
  }
  activeLocks += 1;
}

function unlock(): void {
  activeLocks = Math.max(0, activeLocks - 1);
  if (activeLocks === 0 && previous) {
    document.body.style.overflow = previous.overflow;
    document.body.style.paddingRight = previous.paddingRight;
    previous = null;
  }
}

/** Stops the page behind a modal from scrolling while `active` is true. */
export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active || typeof document === 'undefined') return;
    lock();
    return unlock;
  }, [active]);
}
