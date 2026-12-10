/**
 * The warm-up behind the opening awning: on the first load of the home, the heavy parts (the 3D
 * house, its shaders and textures, the Montagem shader, the photographs) are prepared while the
 * awning is down, so nothing is built in the middle of a scroll afterwards.
 *
 * Each part calls `holdOpening(promise)` from its effect; the opening waits for all of them (and
 * for any registered while it waits), never longer than its own cap.
 */

type Listener = (progress: number) => void;

let warming = false;
let total = 0;
let done = 0;
const pending = new Set<Promise<unknown>>();
const listeners = new Set<Listener>();

const emit = () => {
  const progress = total === 0 ? 0 : done / total;
  for (const listener of listeners) listener(progress);
};

/** Starts a warm-up (once per page load). */
export function beginWarmup(): void {
  warming = true;
}

/** Whether the opening is still down and the parts should prepare now instead of lazily. */
export function isWarming(): boolean {
  return warming;
}

/** Keeps the opening down until `task` settles (ignored once the warm-up is over). */
export function holdOpening(task: Promise<unknown>): void {
  if (!warming) return;
  const tracked = task.then(
    () => undefined,
    () => undefined,
  );
  pending.add(tracked);
  total += 1;
  emit();
  void tracked.then(() => {
    pending.delete(tracked);
    done += 1;
    emit();
  });
}

/** Progress 0…1 of what has been registered so far. */
export function onWarmupProgress(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Resolves when every registered part is ready (or after `capMs`), and ends the warm-up. */
export async function finishWarmup(capMs: number): Promise<void> {
  const cap = new Promise<void>((resolve) => window.setTimeout(resolve, capMs));
  const all = (async () => {
    // let the sibling components mount and register first
    await new Promise((resolve) => window.setTimeout(resolve, 0));
    while (pending.size > 0) await Promise.all([...pending]);
  })();
  await Promise.race([all, cap]);
  warming = false;
}
