import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { OG_SIZE } from "./og-image";

/**
 * Share preview of a game: its cover with the name on it. Made while building,
 * once per game and language, and sent as JPEG, because messengers skip
 * pictures of a megabyte.
 */
export async function gameOgImage(id: string, title: string, line: string) {
  const [cover, bold, medium] = await Promise.all([
    readFile(path.join(process.cwd(), "public/covers", `${id}-960.webp`)),
    readFile(path.join(process.cwd(), "src/assets/barlow-semi-condensed-700.woff")),
    readFile(path.join(process.cwd(), "src/assets/barlow-semi-condensed-600.woff")),
  ]);
  const { width, height } = OG_SIZE;
  const picture = await sharp(cover).resize(width, height, { fit: "cover" }).jpeg({ quality: 94 }).toBuffer();
  const image = new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-end", color: "white", fontFamily: "Barlow", position: "relative" }}>
      {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- a picture inside a picture */}
      <img src={`data:image/jpeg;base64,${picture.toString("base64")}`} width={width} height={height} style={{ position: "absolute", left: 0, top: 0 }} />
      <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 430, display: "flex", backgroundImage: "linear-gradient(to top, rgba(6,12,26,0.94), rgba(6,12,26,0.78) 42%, rgba(6,12,26,0))" }} />
      <div style={{ display: "flex", flexDirection: "column", padding: "0 64px 54px" }}>
        <div style={{ display: "flex", flexWrap: "wrap", fontSize: title.length > 22 ? 84 : 104, fontWeight: 700, lineHeight: 1 }}>
          {/* Word by word: letters around an apostrophe move closer than the picture library reckons with. */}
          {title.split(" ").map((word, index) => <div key={index} style={{ display: "flex", marginRight: word.includes("’") ? "0.04em" : "0.22em" }}>{word}</div>)}
        </div>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", marginTop: 20 }}>
          <div style={{ display: "flex", maxWidth: 780, fontSize: 40, fontWeight: 600, lineHeight: 1.2, textWrap: "balance", color: "rgba(255,255,255,0.92)" }}>{line}</div>
          <div style={{ display: "flex", fontSize: 34, fontWeight: 600, lineHeight: 1.2, color: "rgba(255,255,255,0.8)" }}>geo-nerds.com</div>
        </div>
      </div>
    </div>,
    { ...OG_SIZE, fonts: [{ name: "Barlow", data: bold, weight: 700, style: "normal" }, { name: "Barlow", data: medium, weight: 600, style: "normal" }] },
  );
  const jpeg = await sharp(Buffer.from(await image.arrayBuffer())).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  return new Response(new Uint8Array(jpeg), { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=86400, s-maxage=31536000" } });
}
