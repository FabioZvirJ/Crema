/**
 * Keeps a 3D scene smooth on the machine it runs on: it watches the real frame time and, when the
 * scene stays below a floor (~42 fps by default) for a while, asks the owner to lower its resolution one notch. A softer
 * picture at a steady frame rate reads as smoother than a sharp one that stutters.
 */
export class FrameBudget {
  private average = 1 / 60;
  private slowFor = 0;

  private readonly slowest: number;

  /** `minFps`: the rate below which it starts counting (42 by default). */
  constructor(private readonly lower: () => boolean, minFps = 42) {
    this.slowest = 1 / minFps;
  }

  /** Feeds the time the last frame really took, in seconds. */
  sample(seconds: number): void {
    // a tab switch or a long stall: not the steady cost of a frame. Anything shorter counts, so a
    // machine that only manages a few frames a second still steps down instead of never deciding
    if (!(seconds > 0) || seconds > 1) return;
    // one hitch nudges the average without swamping it; a steady crawl still drags it up
    this.average += (Math.min(seconds, 0.1) - this.average) * 0.08;
    if (this.average <= this.slowest) {
      this.slowFor = 0;
      return;
    }
    this.slowFor += seconds;
    if (this.slowFor > 1.5) {
      this.slowFor = 0;
      // give the new resolution a fresh start before judging it
      if (this.lower()) this.average = 1 / 60;
    }
  }
}
