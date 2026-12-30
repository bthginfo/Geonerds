/**
 * Keeps a picture that is asked for again and again. While the player thinks,
 * only clouds and rays move: the wreath with its 160 parts is then painted
 * once and copied after that, which spares the battery.
 */
export class Still {
  private state = "";
  private image: HTMLCanvasElement | null = null;

  /** `state` names everything the picture depends on. Edges count from the present origin of the canvas, in its present units. */
  draw(ctx: CanvasRenderingContext2D, state: string, box: { left: number; top: number; width: number; height: number }, paint: (ctx: CanvasRenderingContext2D) => void) {
    // Seen for the first time: perhaps it is already gone in the next frame.
    if (state !== this.state) { this.forget(); this.state = state; paint(ctx); return; }
    // On whole pixels, so that the copy looks exactly like the original.
    const at = ctx.getTransform(), left = Math.floor(at.e + box.left * at.a), top = Math.floor(at.f + box.top * at.d);
    if (!this.image) {
      const image = document.createElement("canvas");
      image.width = Math.max(1, Math.ceil(box.width * at.a) + 1);
      image.height = Math.max(1, Math.ceil(box.height * at.d) + 1);
      const own = image.getContext("2d");
      if (!own) { paint(ctx); return; }
      own.setTransform(at.a, 0, 0, at.d, at.e - left, at.f - top);
      paint(own);
      this.image = image;
    }
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.image, left, top);
    ctx.restore();
  }

  forget() {
    if (this.image) this.image.width = 0;
    this.image = null;
    this.state = "";
  }
}
