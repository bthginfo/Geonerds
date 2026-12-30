"use client";

import { useMemo } from "react";
import type { Locale } from "@/lib/types";
import { AtlasMap, Frame } from "./atlas-map";
import { describer } from "./describe";
import { paperOf } from "./ground";
import { Overlay } from "./overlay";
import type { Box, Point } from "./plane";
import type { Scene } from "./scene";
import { FISH, tickAt } from "./stick";
import type { Texts } from "./texts";
import type { Thing } from "./touch";
import css from "./atlas.module.css";

export interface Sticker { prank: number; at: Point; fish: number }
export const fishArt = (index: number) => `/season/april-fish-${(index % 4) + 1}.svg`;

/** A circle as a hand draws it with a pencil, in a box of any shape: the ends pass each other. */
const LOOP: readonly Point[] = [[.6, .065], [.33, -.02], [.05, .17], [.04, .5], [.03, .8], [.3, .97], [.56, .935], [.8, .9], [.97, .72], [.96, .46], [.94, .185], [.69, .04], [.45, .087], [.345, .11], [.26, .15], [.21, .22]];
const loop = (width: number, height: number) => LOOP.map(([x, y], i) => `${i ? (i % 3 === 1 ? "C" : " ") : "M"}${(x * width).toFixed(1)} ${(y * height).toFixed(1)}`).join("");

/** One page of the atlas: heading, frame, map, and what the player has left on it. */
export function Sheet({ scene, solved, things, checked, stickers, circles, ringed, locale, texts, disabled, sheetRef, className, onTap, onPick }: {
  scene: Scene; solved: ReadonlySet<number>; things: readonly Thing[]; checked: readonly string[]; stickers: readonly Sticker[];
  /** Pencil marks around mistakes that were not found. */
  circles: readonly Box[];
  /** The same around the heading. */
  ringed: boolean;
  locale: Locale; texts: Texts; disabled: boolean; sheetRef?: React.Ref<HTMLElement>; className?: string;
  onTap: (point: Point) => void; onPick: (thing: Thing) => void;
}) {
  const { ground, font, title } = scene, { width, height } = ground.size, { heading: letters, above, head, rim } = paperOf(ground.size), right = title.by < 0 || solved.has(title.by);
  const { labelOf } = useMemo(() => describer(scene, things, solved, locale), [scene, things, solved, locale]);
  const [w, h] = [font * FISH[0], font * FISH[1]], heading = things.find((thing) => thing.kind === "title"), onMap = useMemo(() => things.filter((thing) => thing.kind !== "title"), [things]);
  return (
    <section ref={sheetRef} className={`${css.sheet} ${className ?? ""}`} style={{ width: width + 2 * rim, height: height + head + rim }}>
      <div className={css.head} style={{ height: head, paddingInline: rim, paddingTop: above }}>
        <button type="button" className={css.heading} style={{ fontSize: letters }} aria-disabled={disabled} aria-label={heading ? `${labelOf(heading)}${checked.includes("title") ? `, ${texts.checked}` : ""}` : undefined} onClick={() => { if (heading && !disabled) onPick(heading); }}>
          <span data-part="title" className={css.turner}>
            {title.text.wrong === title.text.right ? <span>{title.text.right}</span> : <><span data-part="title:was" style={{ opacity: right ? 0 : 1 }}>{title.text.wrong}</span><span data-part="title:is" style={{ opacity: right ? 1 : 0 }}>{title.text.right}</span></>}
          </span>
          {checked.includes("title") && <Tick />}
          {ringed && <span aria-hidden className={css.ring} />}
        </button>
        <span className={css.credit}>{texts.credit}</span>
      </div>
      <div className={css.plate} style={{ left: rim, top: head, width, height }}>
        <Frame ground={ground} />
        <div className={css.window} style={{ width, height }} data-live={!disabled || undefined}
          onClick={(event) => { if (disabled || (event.target as HTMLElement).closest("button")) return; const box = event.currentTarget.getBoundingClientRect(); onTap([((event.clientX - box.left) * width) / box.width, ((event.clientY - box.top) * height) / box.height]); }}>
          <AtlasMap scene={scene} progress={(prank) => (solved.has(prank) ? 1 : 0)} />
          {things.filter((thing) => thing.kind !== "title" && checked.includes(thing.id)).map((thing) => { const [x, y] = tickAt(scene, thing); return <span key={thing.id} className={css.ticked} style={{ left: x, top: y }}><Tick /></span>; })}
          {stickers.map((sticker) => (
            // eslint-disable-next-line @next/next/no-img-element -- a small drawing from the season, no photo to optimise
            <img key={sticker.prank} src={fishArt(sticker.fish)} alt="" draggable={false} className={css.sticker} style={{ left: sticker.at[0] - w / 2, top: sticker.at[1] - h / 2, width: w, height: h, "--tilt": `${((sticker.fish * 7) % 5) * 7 - 14}deg` } as React.CSSProperties} />
          ))}
          <Overlay things={onMap} labelOf={labelOf} checked={checked} checkedWord={texts.checked} label={texts.map} disabled={disabled} onPick={onPick} />
        </div>
        {circles.map(([x0, y0, x1, y1], i) => <svg key={i} aria-hidden className={css.circle} style={{ left: x0, top: y0, width: x1 - x0, height: y1 - y0, strokeWidth: font * 0.2 }}><path pathLength={1} d={loop(x1 - x0, y1 - y0)} /></svg>)}
      </div>
    </section>
  );
}

function Tick() {
  return <svg viewBox="0 0 16 16" className={css.tick} aria-hidden><circle cx="8" cy="8" r="7.2" /><path d="M4.6 8.3l2.4 2.4 4.4-5" /></svg>;
}
