/** The painted Earth as a picture to keep: the globe in clouds of powder and two lines of text. */

/** Pixels, and where the globe stands. */
export const PICTURE = { width: 1080, height: 1350, x: 540, y: 552, radius: 372 };

const TYPE = "image/jpeg", fileOf = (blob: Blob, name: string) => new File([blob], `${name}.jpg`, { type: TYPE });

/** The font the page uses for headlines, by its generated name. */
const signs = () => getComputedStyle(document.documentElement).getPropertyValue("--font-signs").trim() || getComputedStyle(document.body).getPropertyValue("--font-signs").trim() || "sans-serif";

/** `globe` is a square picture; its ball has a radius of `ball` times the width. */
export function composePicture({ ground, globe, ball, title, line, site }: { ground: HTMLCanvasElement; globe: HTMLCanvasElement; ball: number; title: string; line: string; site: string }): Promise<Blob | null> {
  const { width, height, x, y, radius } = PICTURE, canvas = document.createElement("canvas"), context = canvas.getContext("2d");
  if (!context) return Promise.resolve(null);
  canvas.width = width;
  canvas.height = height;
  context.drawImage(ground, 0, 0);
  context.save();
  context.beginPath();
  // A hair inside the edge, so that nothing of the ground behind the ball shows.
  context.arc(x, y, radius - 0.7, 0, Math.PI * 2);
  context.clip();
  context.imageSmoothingQuality = "high";
  context.drawImage(globe, x - radius / ball / 2, y - radius / ball / 2, radius / ball, radius / ball);
  context.restore();
  const font = signs();
  context.textAlign = "center";
  context.fillStyle = "#fff";
  let size = 82;
  do { context.font = `700 ${size}px ${font}`; size -= 4; } while (context.measureText(title).width > width - 120 && size > 40);
  context.fillText(title, x, 1162);
  context.font = `600 44px ${font}`;
  context.fillStyle = "#e6dcff";
  context.fillText(line, x, 1226);
  context.font = `600 32px ${font}`;
  context.fillStyle = "#d3c1f7";
  context.fillText(site, x, 1300);
  return new Promise((done) => canvas.toBlob(done, TYPE, 0.92));
}

/** On phones the picture goes through the share sheet, which can also store it. Elsewhere it is downloaded. */
export function canShare(name: string): boolean {
  try {
    return window.matchMedia("(pointer: coarse)").matches && typeof navigator.share === "function" && Boolean(navigator.canShare?.({ files: [fileOf(new Blob(["-"]), name)] }));
  } catch { return false; }
}

/** Resolves to false when the player closed the share sheet. */
export async function keepPicture(blob: Blob, name: string): Promise<boolean> {
  if (canShare(name)) {
    try {
      await navigator.share({ files: [fileOf(blob, name)] });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return false;
    }
  }
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url;
  link.download = `${name}.jpg`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  return true;
}
