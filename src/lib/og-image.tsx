import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";

/**
 * Pictures shown with a shared link. They are made while building, once per
 * page and language, and sent as JPEG, because messengers skip pictures of a
 * megabyte.
 */
export const OG_SIZE = { width: 1200, height: 630 };

/** Covers on the picture of Home: different subjects and colours, no festival. */
const WALL = [["world-empire", "flags", "letter-atlas"], ["sky-courier", "map-click", "origin"]];

/** A cover as Satori can draw it. */
async function cover(id: string, width: number, height: number) {
  const file = await readFile(path.join(process.cwd(), "public/covers", `${id}-960.webp`));
  return `data:image/jpeg;base64,${(await sharp(file).resize(width, height, { fit: "cover" }).jpeg({ quality: 94 }).toBuffer()).toString("base64")}`;
}

async function jpeg(picture: React.ReactElement) {
  const [bold, medium] = await Promise.all([
    readFile(path.join(process.cwd(), "src/assets/barlow-semi-condensed-700.woff")),
    readFile(path.join(process.cwd(), "src/assets/barlow-semi-condensed-600.woff")),
  ]);
  const image = new ImageResponse(picture, { ...OG_SIZE, fonts: [{ name: "Barlow", data: bold, weight: 700, style: "normal" }, { name: "Barlow", data: medium, weight: 600, style: "normal" }] });
  const data = await sharp(Buffer.from(await image.arrayBuffer())).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(data), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=86400, s-maxage=31536000" } });
}

/** Word by word: letters around an apostrophe move closer than the picture library reckons with. */
function Title({ text, size }: { text: string; size: number }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", fontSize: size, fontWeight: 700, lineHeight: 1 }}>
      {text.split(" ").map((word, index) => <div key={index} style={{ display: "flex", marginRight: word.includes("’") ? "0.04em" : "0.22em" }}>{word}</div>)}
    </div>
  );
}

/** A game: its cover with the name on it. */
export async function gameOgImage(id: string, title: string, line: string) {
  const { width, height } = OG_SIZE;
  const picture = await cover(id, width, height);
  return jpeg(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", color: "white", fontFamily: "Barlow", position: "relative" }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- a picture inside a picture */}
      <img src={picture} width={width} height={height} style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 430, display: "flex", backgroundImage: "linear-gradient(to top, rgba(6,12,26,0.94), rgba(6,12,26,0.78) 42%, rgba(6,12,26,0))" }} />
      <div style={{ display: "flex", flexDirection: "column", padding: "0 64px 54px" }}>
        <Title text={title} size={title.length > 22 ? 84 : 104} />
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 20 }}>
          <div style={{ display: "flex", maxWidth: 780, fontSize: 40, fontWeight: 600, lineHeight: 1.2, textWrap: "balance", color: "rgba(255,255,255,0.92)" }}>{line}</div>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 600, lineHeight: 1.2, color: "rgba(255,255,255,0.8)" }}>geo-nerds.com</div>
        </div>
      </div>
    </div>,
  );
}

/** Home and every page without a picture of its own: a wall of covers. */
export async function homeOgImage(title: string, line: string) {
  const [width, height] = [384, 240];
  const wall = await Promise.all(WALL.map((column) => Promise.all(column.map((id) => cover(id, width, height)))));
  return jpeg(
    <div style={{ width: "100%", height: "100%", display: "flex", color: "white", fontFamily: "Barlow", position: "relative", backgroundImage: "linear-gradient(135deg, #1d5fe0, #2b2a8f)" }}>
      <div style={{ position: "absolute", left: 474, top: -92, display: "flex", transform: "rotate(-9deg)" }}>
        {wall.map((column, x) => (
          <div key={x} style={{ display: "flex", flexDirection: "column", marginLeft: x ? 20 : 0, marginTop: x ? 0 : 64 }}>
            {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- a picture inside a picture */}
            {column.map((src, y) => <img key={y} src={src} width={width} height={height} style={{ borderRadius: 22, marginTop: y ? 20 : 0 }} />)}
          </div>
        ))}
      </div>
      <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 860, display: "flex", backgroundImage: "linear-gradient(to right, #1c4fcb 52%, rgba(28,79,203,0.82) 66%, rgba(28,79,203,0))" }} />
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", width: 610, padding: "0 0 0 64px" }}>
        <div style={{ display: "flex", fontSize: 40, fontWeight: 600 }}>GeoNerds</div>
        <div style={{ display: "flex", marginTop: 26 }}><Title text={title} size={98} /></div>
        <div style={{ display: "flex", marginTop: 26, maxWidth: 520, fontSize: 38, fontWeight: 600, lineHeight: 1.25, color: "rgba(255,255,255,0.92)" }}>{line}</div>
      </div>
    </div>,
  );
}
