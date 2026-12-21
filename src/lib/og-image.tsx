import { ImageResponse } from "next/og";

export const OG_SIZE = { width: 1200, height: 630 };

/** Share preview: name, one line and the globe grid used on Home. */
export function ogImage(title: string, line: string) {
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, color: "white", backgroundImage: "linear-gradient(135deg, #1d5fe0, #2b2a8f)", position: "relative" }}>
      <svg width="760" height="760" viewBox="0 0 400 400" style={{ position: "absolute", right: -170, top: -90 }}>
        <g fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.6">
          <circle cx="200" cy="200" r="180" /><ellipse cx="200" cy="200" rx="120" ry="180" /><ellipse cx="200" cy="200" rx="56" ry="180" />
          <path d="M20 200h360M40 120h320M40 280h320M90 56h220M90 344h220" />
        </g>
      </svg>
      <div style={{ display: "flex", fontSize: 36, fontWeight: 700 }}>GeoNerds</div>
      <div style={{ display: "flex", flexDirection: "column", maxWidth: 900 }}>
        <div style={{ display: "flex", fontSize: 92, fontWeight: 800, lineHeight: 1.05 }}>{title}</div>
        <div style={{ display: "flex", marginTop: 24, fontSize: 38, lineHeight: 1.35, color: "rgba(255,255,255,0.88)" }}>{line}</div>
      </div>
      <div style={{ display: "flex", fontSize: 30, color: "rgba(255,255,255,0.8)" }}>geo-nerds.com</div>
    </div>,
    OG_SIZE,
  );
}
