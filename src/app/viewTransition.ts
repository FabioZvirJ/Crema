import { flushSync } from 'react-dom';

type DocumentWithTransitions = Document & {
  startViewTransition?: (update: () => void) => { finished: Promise<void> };
};

/** View transition name shared by a flavor's picture on its card and in the flavor modal. */
export const FLAVOR_PHOTO_TRANSITION = 'flavor-photo';

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Runs a state update as a shared-element View Transition: `source` carries `name` in the old
 * snapshot, the element rendered by `update` carries it in the new one, and the browser morphs
 * one into the other. Without support (or with reduced motion) the update simply runs.
 */
export function morphInto(
  source: HTMLElement | null,
  name: string,
  update: () => void,
  /** A class on <html> for the length of the transition, to give one transition its own choreography. */
  rootClass?: string,
): void {
  const doc = typeof document === 'undefined' ? null : (document as DocumentWithTransitions);
  if (!source || !doc?.startViewTransition || prefersReducedMotion()) {
    update();
    return;
  }
  source.style.viewTransitionName = name;
  const root = doc.documentElement;
  if (rootClass) root.classList.add(rootClass);
  const done = () => {
    if (rootClass) root.classList.remove(rootClass);
  };
  try {
    const transition = doc.startViewTransition(() => {
      source.style.viewTransitionName = '';
      flushSync(update);
    });
    transition.finished.then(done, done);
  } catch {
    source.style.viewTransitionName = '';
    done();
    update();
  }
}
