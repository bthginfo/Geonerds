"use client";

import { fishArt } from "./sheet";
import type { Texts } from "./texts";
import css from "./atlas.module.css";

/** The catch so far: paper fish on a string, one peg for every page. */
export function Catch({ marks, total, texts }: { /** For every page done whether its fish was caught. */ marks: readonly boolean[]; total: number; texts: Texts }) {
  const caught = marks.filter(Boolean).length;
  return (
    <div role="img" aria-label={texts.catch(caught)} className={css.catch} style={{ "--pegs": total } as React.CSSProperties}>
      <svg className={css.string} viewBox="0 0 100 10" preserveAspectRatio="none" aria-hidden><path d="M0 1Q50 11 100 1" vectorEffect="non-scaling-stroke" /></svg>
      {Array.from({ length: total }, (_, i) => {
        const at = (i + 0.5) / total, sag = 4 * at * (1 - at);
        return (
          <span key={i} className={css.peg} data-state={marks[i] === undefined ? "open" : marks[i] ? "caught" : "gone"} style={{ "--sag": sag, "--lean": `${((i * 5) % 7) * 3 - 9}deg` } as React.CSSProperties}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a small drawing from the season */}
            {marks[i] && <img src={fishArt(i)} alt="" draggable={false} />}
          </span>
        );
      })}
    </div>
  );
}
