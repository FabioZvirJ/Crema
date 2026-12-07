/**
 * Preloads the Lab experience and its 3D Batel vitrine scene in parallel when the door nears viewport.
 */
type LabModule = typeof import('./LabExperience');

let loaded: LabModule | null = null;
let pending: Promise<LabModule> | null = null;

export function preloadLab(): Promise<LabModule> {
  pending ??= import('./LabExperience').then((module) => {
    loaded = module;
    return module;
  });
  void import('./VitrineScene').catch(() => undefined);
  return pending;
}

/** The Lab module if it has already arrived (render it directly, without Suspense). */
export function loadedLab(): LabModule | null {
  return loaded;
}
