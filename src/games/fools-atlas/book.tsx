"use client";

import { fishArt } from "./sheet";
import type { Texts } from "./texts";
import css from "./atlas.module.css";

const RAYS = Array.from({ length: 16 }, (_, i) => { const long = i % 4 === 0 ? 46 : i % 2 === 0 ? 33 : 24, turn = (i * Math.PI) / 8, wide = i % 4 === 0 ? 8 : 6, at = (reach: number, angle: number) => `${(50 + Math.sin(angle) * reach).toFixed(1)} ${(50 - Math.cos(angle) * reach).toFixed(1)}`; return { tip: at(long, turn), left: at(wide, turn - Math.PI / 8), right: at(wide, turn + Math.PI / 8) }; });

/** The cloth cover of the atlas, seen from the front or, with the catch stuck on it, from the back. */
export function Cover({ texts, catches, className }: { texts: Texts; /** Pages whose fish was caught; only on the back. */ catches?: readonly number[]; className?: string }) {
  return (
    <div aria-hidden className={`${css.cover} ${className ?? ""}`}>
      <span className={css.gilt} />
      {!catches ? (
        <div className={css.front}>
          <svg viewBox="0 0 100 100" className={css.emblem}>
            <circle cx="50" cy="50" r="38" /><circle cx="50" cy="50" r="35" />
            {RAYS.map((ray, i) => <g key={i}><path className={css.light} d={`M50 50L${ray.left}L${ray.tip}z`} /><path className={css.dim} d={`M50 50L${ray.right}L${ray.tip}z`} /></g>)}
          </svg>
          <p className={css.name}>{texts.cover}<span>{texts.coverSub}</span></p>
        </div>
      ) : catches.map((page, i) => {
        // Spread over the back like stickers on a school bag: rows of three, a little out of line.
        const rows = Math.ceil(catches.length / 3), row = Math.floor(i / 3), inRow = Math.min(3, catches.length - row * 3), col = i % 3;
        const x = (col + 0.5 + (((i * 37) % 11) - 5) / 40) / inRow, y = (row + 0.5 + (((i * 23) % 9) - 4) / 32) / rows;
        // eslint-disable-next-line @next/next/no-img-element -- a small drawing from the season
        return <img key={page} src={fishArt(page)} alt="" className={css.trophy} style={{ left: `${12 + x * 76}%`, top: `${10 + y * 80}%`, "--tilt": `${((i * 47) % 50) - 25}deg`, animationDelay: `${420 + i * 70}ms` } as React.CSSProperties} />;
      })}
    </div>
  );
}
