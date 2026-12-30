"use client";

import { useState } from "react";
import { Check as Tick, X } from "lucide-react";
import { AnswerTiles, tileClass, useNumberKeys } from "@/components/game/answers";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Picture as PictureData, PickPuzzle } from "../puzzles";
import css from "../street.module.css";
import { Biscuit, Dough } from "./biscuit";
import { DoorStage, Flag, flagCode, tap, useDoor, type BoardProps } from "./kit";

const NIGHT = new Set<PictureData["type"]>(["sky", "sign", "hole"]);

/** One question with a few answers: names, flags, biscuits or whole sentences. `lead` stands above the question. */
export function PickBoard({ puzzle, onDone, done, lead }: BoardProps<PickPuzzle> & { lead?: React.ReactNode }) {
  const { locale } = useDoor();
  const [picked, setPicked] = useState<string | null>(null), [clues, setClues] = useState(1);
  const pick = (id: string) => {
    if (picked !== null) return;
    const option = puzzle.options.find((entry) => entry.id === id)!;
    setPicked(id);
    onDone({ good: id === puzzle.right, quality: puzzle.picture.type === "wishes" ? 1 - (clues - 1) * 0.3 : 1, picked: { label: option.label[locale], flag: option.cca3 && flagCode(option.cca3) } });
  };
  useNumberKeys((index) => { const option = puzzle.options[index]; if (option) pick(option.id); }, picked === null && puzzle.show !== "names");

  const ask = <>{lead}{puzzle.ask[locale]}</>;
  if (puzzle.show === "cookies") return <DoorStage ask={ask} picture={<Tray puzzle={puzzle} picked={picked} onPick={pick} done={done} />} />;
  const picture = puzzle.picture.type === "wishes" ? <WishList clues={puzzle.picture.clues.map((clue) => clue[locale])} shown={done ? puzzle.picture.clues.length : clues} onMore={() => { tap(); setClues((n) => n + 1); }} /> : <Picture picture={puzzle.picture} />;
  return <DoorStage ask={ask} night={NIGHT.has(puzzle.picture.type)} picture={picture}>
    {puzzle.show === "names" && <AnswerTiles night options={puzzle.options.map((option) => ({ id: option.id, label: option.label[locale], flag: flagCode(option.cca3!) }))} correctId={puzzle.right} picked={picked} answered={done} onPick={pick} />}
    {puzzle.show === "sentences" && <div className="grid gap-2">{puzzle.options.map((option) => { const right = done && option.id === puzzle.right, wrong = done && option.id === picked && !right; return <button key={option.id} type="button" disabled={done} onClick={() => pick(option.id)} className={cn(tileClass(right ? "right" : wrong ? "wrong" : done ? "rest" : "open", true))}><span className="min-w-0 flex-1">{option.label[locale]}</span>{right && <Tick className="h-5 w-5 shrink-0" aria-hidden />}{wrong && <X className="h-5 w-5 shrink-0" aria-hidden />}</button>; })}</div>}
    {puzzle.show === "flags" && <div className="grid grid-cols-2 gap-2.5">{puzzle.options.map((option, i) => { const right = done && option.id === puzzle.right, wrong = done && option.id === picked && !right; return <button key={option.id} type="button" disabled={done} onClick={() => pick(option.id)} aria-label={done ? option.label[locale] : `${locale === "de" ? "Flagge" : "Flag"} ${i + 1}`} className={cn("grid min-h-24 place-items-center rounded-2xl border-2 bg-slate-950/45 p-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white enabled:hover:border-white/50", right ? "tile-pop border-success" : wrong ? "border-danger" : "border-white/15", done && !right && !wrong && "opacity-55")}><Flag cca3={option.cca3!} className="w-full max-w-44 rounded-md" /></button>; })}</div>}
  </DoorStage>;
}

/** Four biscuits on a baking tray. */
function Tray({ puzzle, picked, onPick, done }: { puzzle: PickPuzzle; picked: string | null; onPick: (id: string) => void; done: boolean }) {
  const { locale } = useDoor();
  return <div role="group" aria-label={locale === "de" ? "Plätzchen" : "Biscuits"} className="absolute inset-0 grid grid-cols-2 grid-rows-2 gap-[2.5cqmin] p-[3cqmin]" style={{ background: "radial-gradient(circle at 30% 20%, #5b6479, #3a4156 70%)" }}>
    {puzzle.options.map((option, i) => {
      const right = done && option.id === puzzle.right, wrong = done && option.id === picked && !right;
      return <button key={option.id} type="button" disabled={done} onClick={() => onPick(option.id)} aria-label={done ? option.label[locale] : `${locale === "de" ? "Plätzchen" : "Biscuit"} ${i + 1}`}
        className={cn("relative flex min-h-0 min-w-0 flex-col items-center justify-center rounded-2xl border-2 bg-black/15 p-[1.5cqmin] transition-transform enabled:hover:bg-white/10 enabled:active:scale-[.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none", right ? "tile-pop border-success" : wrong ? "border-danger" : "border-white/10")}>
        {done && <span className={cn("mb-1 flex max-w-full items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-bold leading-tight", right ? "bg-success text-white dark:text-emerald-950" : wrong ? "bg-danger text-white dark:text-red-950" : "bg-black/45 text-white")}>{right && <Tick className="h-3.5 w-3.5 shrink-0" aria-hidden />}{wrong && <X className="h-3.5 w-3.5 shrink-0" aria-hidden />}{option.label[locale]}</span>}
        <Biscuit cca3={option.id} className={cn("min-h-0 w-full flex-1 drop-shadow-lg transition-opacity", done && !right && !wrong && "opacity-70")} />
      </button>;
    })}
  </div>;
}

function WishList({ clues, shown, onMore }: { clues: string[]; shown: number; onMore: () => void }) {
  const { texts, locale } = useDoor();
  return <div className="flex h-full w-full flex-col items-center justify-center gap-[3cqh] p-[4cqmin]">
    <div className="w-full max-w-[27rem] -rotate-1 rounded-md bg-[#fffaf0] px-[6cqmin] py-[4.5cqmin] text-[#3a2412] shadow-[0_10px_24px_-8px_rgb(70_30_0/.6)]">
      <p className="font-display text-[clamp(1.05rem,5.4cqmin,1.6rem)] font-bold leading-tight text-[#a3202c]">{locale === "de" ? "Mein Wunschzettel" : "My wish list"}</p>
      <ol className="mt-[2cqmin] text-[clamp(.95rem,4.4cqmin,1.25rem)] font-medium leading-snug" aria-live="polite">{clues.map((clue, i) => <li key={i} className={cn("border-b border-[#e0c69b] py-[1.6cqmin]", i >= shown && "text-transparent")} aria-hidden={i >= shown}>{clue}</li>)}</ol>
    </div>
    {shown < clues.length && <Button variant="secondary" onClick={onMore} className="min-h-11">{texts.wishes.next}</Button>}
  </div>;
}

/** Fir needles hanging from a twig, in two layers. */
const NEEDLES = [0, 1].map((layer) => Array.from({ length: 58 }, (_, i) => { const x = -2 + i * 3.6 + layer * 1.7, y = 6 + 10.5 * Math.sin((Math.max(0, x) / 200) * Math.PI), a = ((62 + ((i * 47 + layer * 23) % 62)) * Math.PI) / 180, long = 9 + ((i * 31 + layer * 13) % 8), up = i % 4 === 3; return `M${x.toFixed(1)} ${y.toFixed(1)}l${(Math.cos(a) * long).toFixed(1)} ${((up ? -0.75 : 1) * Math.sin(a) * long).toFixed(1)}`; }).join(""));
/** What can be seen in the window. */
export function Picture({ picture }: { picture: PictureData }) {
  const { locale } = useDoor();
  if (picture.type === "cookie") return <div className="absolute inset-0 grid place-items-center" style={{ background: "repeating-linear-gradient(92deg, #a66a3a 0 60px, #9c6234 60px 62px, #ab7040 62px 118px, #97602f 118px 120px)" }}><span className="absolute inset-0" style={{ background: "radial-gradient(60% 55% at 50% 50%, rgb(255 246 224 / .5), transparent 70%)" }} /><Biscuit cca3={picture.cca3} className="relative h-[88cqh] max-w-[92cqw]" /></div>;
  if (picture.type === "hole") return <Dough cca3={picture.cca3} />;
  if (picture.type === "flag") return <div className="grid h-full w-full place-items-center overflow-hidden pt-[5cqh]"><div className="relative" style={{ width: "min(70cqw, 88cqh)" }}>
    <svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden className="absolute left-1/2 top-[-9px] h-[14px] w-[140cqw] -translate-x-1/2"><path d="M0 0Q100 24 200 0" stroke="#6b431f" strokeWidth={3} fill="none" vectorEffect="non-scaling-stroke" /></svg>
    <Flag cca3={picture.cca3} className="w-full rounded-md shadow-[0_12px_26px_-10px_rgb(70_30_0/.7)]" />
    {[8, 92].map((x) => <span key={x} aria-hidden className="absolute -top-3 h-7 w-2.5 -translate-x-1/2 rounded-[3px] bg-gradient-to-b from-[#f0c98c] to-[#b9803f] shadow" style={{ left: `${x}%` }} />)}
  </div></div>;
  if (picture.type === "card") return <div className="relative grid h-full w-full place-items-center" style={{ background: "repeating-linear-gradient(90deg, #7c4a28 0 70px, #74431f 70px 72px)" }}>
    <div className="relative flex aspect-[1.45] w-[min(90cqw,122cqh)] -rotate-2 flex-col justify-center rounded-lg bg-[#fff8e8] p-[5cqmin] text-[#2f1a10] shadow-[0_16px_32px_-12px_rgb(0_0_0/.7)]" style={{ backgroundImage: "radial-gradient(circle at 12% 18%, #e8434d 0 1.3cqmin, transparent 1.4cqmin), radial-gradient(circle at 17% 24%, #e8434d 0 1.3cqmin, transparent 1.4cqmin)" }}>
      <svg viewBox="0 0 60 60" aria-hidden className="absolute left-[3%] top-[4%] w-[19%]"><path d="M30 30C10 30 4 20 3 8C15 6 27 12 30 30ZM30 30C32 12 42 5 55 6C56 19 48 29 30 30Z" fill="#1c7a4d" /><path d="M30 30L8 12M30 30L51 10" stroke="#0f5232" strokeWidth={1.6} /><circle cx={27} cy={32} r={4.5} fill="#cf2233" /><circle cx={34} cy={33} r={4.5} fill="#e8434d" /></svg>
      <svg viewBox="0 0 60 50" aria-hidden className="absolute right-[4%] top-[6%] w-[19%]"><rect x={14} y={2} width={42} height={46} fill="#fff" stroke="#c9b48a" strokeWidth={2} strokeDasharray="3 2.4" /><rect x={19} y={7} width={32} height={36} fill="#1f3a7a" /><path d="M35 12l3.5 8 8.5.7-6.5 5.6 2 8.400L35 30.200l-7.5 4.5 2-8.4-6.5-5.6 8.5-.7Z" fill="#ffd76a" /><path d="M2 12q8-6 16 0t16 0M2 20q8-6 16 0t16 0M2 28q8-6 16 0t16 0" stroke="#2f1a10" strokeWidth={1.4} fill="none" opacity={0.55} /></svg>
      <p lang={picture.lang} className="mt-[9%] text-balance text-center font-display font-bold leading-[1.12]" style={{ fontSize: `clamp(1.6rem, ${picture.text.length > 18 ? 10 : 13}cqmin, 3.6rem)` }}>{picture.text}</p>
      <svg viewBox="0 0 200 12" aria-hidden className="mx-auto mt-[2.5cqmin] w-[62%]"><path d="M2 6q12-8 24 0t24 0t24 0t24 0t24 0t24 0t24 0t24 0" stroke="#cf2233" strokeWidth={2.4} fill="none" strokeLinecap="round" /></svg>
    </div></div>;
  if (picture.type === "sign") { const text = picture.text[locale]; return <Outside><div className="absolute inset-x-0 bottom-[17%] flex flex-col items-center"><div className="relative rounded-lg border-[3px] border-[#1d2036] bg-[#ffd23f] px-[5cqw] py-[3.5cqh] text-center font-display font-bold leading-none text-[#1d2036] shadow-[0_10px_20px_-8px_rgb(0_0_0/.6)]" style={{ fontSize: `clamp(1.5rem, ${Math.min(13, 92 / Math.max(6, text.length))}cqw, 3.6rem)` }}><svg viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden className="absolute -inset-x-2 -top-[13px] h-5 w-[calc(100%+16px)]"><path d="M0 18C-2 6 14 3 40 5C80 0 120 6 150 3C184 2 204 6 200 18C190 24 176 14 160 16C130 22 110 13 80 17C50 22 20 14 0 18Z" fill="#f3f7ff" /></svg>{text}</div><span className="h-[20cqh] w-2.5 bg-gradient-to-r from-[#8e98b8] to-[#5b6488]" /></div></Outside>; }
  if (picture.type === "sky") return <Outside>{Array.from({ length: picture.stars }, (_, i) => { const row = picture.stars > 6 ? i % 2 : 0, columns = picture.stars > 6 ? Math.ceil(picture.stars / 2) : picture.stars, column = picture.stars > 6 ? Math.floor(i / 2) : i, x = ((column + (picture.stars > 6 && row ? 1 : 0.5)) / (columns + (picture.stars > 6 ? 0.5 : 0))) * 100; return <span key={i} className={cn("absolute top-0 -translate-x-1/2", css.sway)} style={{ left: `${x}%`, animationDelay: `${i * -0.7}s` }}><span className="mx-auto block w-px bg-white/60" style={{ height: `${(row ? 40 : 15) + ((i * 7) % 9)}cqh` }} /><svg viewBox="0 0 24 24" aria-hidden className="mx-auto -mt-1 w-[clamp(26px,10.5cqmin,54px)] drop-shadow-[0_0_8px_rgb(255_215_106/.8)]"><path d="M12 1.500l3.2 6.9 7.5.9-5.5 5.2 1.4 7.400L12 18.3 5.4 21.900l1.4-7.400L1.3 9.300l7.5-.9Z" fill="#ffd76a" stroke="#fff3c4" strokeWidth={1} strokeLinejoin="round" /></svg></span>; })}</Outside>;
  if (picture.type === "bauble") return <div className="relative h-full w-full">
    <svg viewBox="0 0 200 40" preserveAspectRatio="xMidYMin slice" aria-hidden className="absolute inset-x-0 top-0 h-[26%] w-full"><path d={NEEDLES[0]} stroke="#14502f" strokeWidth={3.4} strokeLinecap="round" /><path d="M-4 6C40 20 110 20 204 5" stroke="#5a3a1c" strokeWidth={4} fill="none" /><path d={NEEDLES[1]} stroke="#267a4c" strokeWidth={2.8} strokeLinecap="round" /></svg>
    <div className={cn("absolute left-1/2 top-[9%] flex -translate-x-1/2 flex-col items-center", css.sway)}>
      <span className="h-[7cqh] w-[2px] bg-[#8a5a1c]" /><span className="h-[4cqmin] w-[9cqmin] rounded-t-md bg-gradient-to-r from-[#a86f14] via-[#ffe08a] to-[#b8801f]" />
      <span className="relative block overflow-hidden rounded-full shadow-[0_18px_34px_-14px_rgb(70_30_0/.75)]" style={{ width: "min(72cqw, 73cqh)", aspectRatio: 1 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={`/flags-true/${flagCode(picture.cca3)}.svg`} alt="" draggable={false} className="absolute inset-0 h-full w-full object-cover" />
        <span className="absolute inset-0 rounded-full" style={{ background: "radial-gradient(circle at 33% 27%, rgb(255 255 255 / .85) 0 3%, rgb(255 255 255 / .32) 11%, transparent 30%), radial-gradient(circle at 50% 46%, transparent 52%, rgb(20 8 30 / .34) 78%, rgb(10 4 20 / .62))" }} />
        <span className="absolute left-[15%] top-[24%] h-[24%] w-[9%] rotate-[24deg] rounded-full bg-white/45" />
      </span>
    </div></div>;
  return null;
}

/** View from the window: hills under snow. */
export function Outside({ children }: { children?: React.ReactNode }) {
  return <div className="absolute inset-0"><svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMax slice" aria-hidden className="absolute inset-0 h-full w-full"><g fill="#fff">{Array.from({ length: 34 }, (_, i) => <circle key={i} cx={(i * 61.8) % 400} cy={(i * 37.3) % 190} r={0.6 + ((i * 7) % 4) * 0.3} opacity={0.75} />)}</g><path d="M0 210C70 160 130 190 200 205C270 160 340 170 400 200V300H0Z" fill="#7d84c6" /><path d="M0 245C90 215 170 250 250 240C320 225 370 235 400 245V300H0Z" fill="#dfe8fb" /><g fill="#28356f"><path d="M40 246l11-34 11 34ZM66 250l8-26 8 26ZM322 240l12-38 12 38ZM350 244l8-26 8 26Z" /></g></svg>{children}</div>;
}
