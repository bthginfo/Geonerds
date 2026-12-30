"use client";

import { useMemo } from "react";
import type { Locale } from "@/lib/types";
import { circlesOf } from "./circle";
import type { PageState } from "./play";
import type { Point } from "./plane";
import type { Scene } from "./scene";
import { Sheet, type Sticker } from "./sheet";
import { stickAt } from "./stick";
import { TEXTS } from "./texts";
import { thingsOf, type Thing } from "./touch";
import css from "./atlas.module.css";

/** A page as it lies in the book: the drawing and everything the player has done to it. */
export interface Laid { index: number; scene: Scene; state: PageState }

/** What the drawing has to show of all that has happened: the things as they are now, the fish stuck on, the pencil marks. */
function tracesOf(scene: Scene, { solved: done, caught, given, busy }: PageState, index: number) {
  const solved = new Set(done), found = new Set(caught.map(({ prank }) => prank)), stickers: Sticker[] = [];
  done.forEach((prank, i) => {
    if (found.has(prank)) stickers.push({ prank, fish: index + stickers.length, at: stickAt(scene, new Set(done.slice(0, i + 1)), prank, stickers.map((one) => one.at)) });
  });
  const shown = given ? [...done, ...(busy === null ? [] : [busy])].filter((prank) => !found.has(prank)) : [];
  const heading = (prank: number) => scene.pranks[prank].kind === "title";
  return { solved, things: thingsOf(scene, solved), stickers, circles: shown.filter((prank) => !heading(prank)).flatMap((prank) => circlesOf(scene, prank)), ringed: shown.some(heading) };
}

/** The page with its paper fish, and with pencil marks around pranks that had to be shown. */
export function LaidPage({ page: { index, scene, state }, locale, sheetRef, disabled, turning, onTap, onPick }: {
  page: Laid; locale: Locale; sheetRef?: React.Ref<HTMLElement>; disabled: boolean; turning: boolean; onTap: (point: Point) => void; onPick: (thing: Thing) => void;
}) {
  const traces = useMemo(() => tracesOf(scene, state, index), [scene, state, index]);
  return <Sheet scene={scene} {...traces} checked={state.checked} locale={locale} texts={TEXTS[locale]} disabled={disabled} sheetRef={sheetRef} className={turning ? css.turning : undefined} onTap={onTap} onPick={onPick} />;
}
