/** Frame time above which the picture counts as not smooth (about 40 fps). */
const SLOW = 1 / 40;
const MIN_RATIO = 0.6;
const WARM_UP = 1;
const WINDOW_SECONDS = 1.2;

/**
 * Picks the render resolution from measured frame times. A step down that does
 * not make frames faster is taken back: phones in battery saver cap the frame
 * rate, and a blurry picture would gain nothing there.
 */
export class FrameGovernor {
  private samples: number[] = [];
  private elapsed = 0;
  private warm = 0;
  private trial: { ratio: number; frame: number } | null = null;
  /** Frame time that lower resolution could not improve. */
  private accepted = 0;

  constructor(public ratio: number) {}

  /** After a pause the first frames say nothing about speed. */
  reset() { this.samples = []; this.elapsed = 0; this.warm = 0; }

  /** Takes one frame time in seconds; returns true when the resolution changed. */
  push(seconds: number): boolean {
    if (seconds > 0.5) { this.reset(); return false; }
    if (this.warm < WARM_UP) { this.warm += seconds; return false; }
    this.samples.push(seconds);
    this.elapsed += seconds;
    if (this.elapsed < WINDOW_SECONDS || this.samples.length < 8) return false;
    const sorted = this.samples.sort((a, b) => a - b);
    const frame = sorted[sorted.length >> 1];
    this.samples = [];
    this.elapsed = 0;

    if (this.trial) {
      const { ratio, frame: before } = this.trial;
      this.trial = null;
      if (frame > before * 0.9) { this.accepted = Math.max(frame, before); this.ratio = ratio; return true; }
    }
    if (frame <= SLOW || this.ratio <= MIN_RATIO || frame < this.accepted * 1.3) return false;
    this.trial = { ratio: this.ratio, frame };
    this.ratio = Math.max(MIN_RATIO, this.ratio * (frame > 1 / 20 ? 0.6 : 0.7));
    return true;
  }
}
