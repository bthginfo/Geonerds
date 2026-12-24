"use client";

import { useMemo, useState } from "react";
import { Dices, Play, Search } from "lucide-react";
import { countryName } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { normalize } from "@/lib/fuzzy";
import { FlagImage } from "@/components/flag-image";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { PLAYER, countriesOf, goalCount } from "./engine";
import { MAP_IDS, countryOf, empireMap, type MapId } from "./maps";
import type { EmpireSave } from "./storage";

export function SetupPanel({ mapId, home, save, practice, onMap, onHome, onRandom, onStart, onResume }: {
  mapId: MapId; home: string; save: EmpireSave; practice: boolean;
  onMap: (id: MapId) => void; onHome: (code: string) => void; onRandom: () => void; onStart: () => void; onResume: () => void;
}) {
  const { t, locale } = useT();
  const [choosing, setChoosing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [fresh, setFresh] = useState<MapId | null>(null);
  const [query, setQuery] = useState("");
  const map = empireMap(mapId);
  const name = (code: string) => countryName(countryOf(code), locale);
  const slot = practice ? undefined : save.slots[mapId];
  const record = save.records[mapId];
  const held = slot ? countriesOf(slot, PLAYER).length : 0;
  const list = useMemo(() => {
    const wanted = normalize(query);
    return map.countries.map(countryOf).filter((c) => !wanted || [c.name.en, c.name.de].some((n) => normalize(n).includes(wanted))).sort((a, b) => countryName(a, locale).localeCompare(countryName(b, locale), locale));
  }, [map, query, locale]);

  return (
    <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain p-1">
      <fieldset>
        <legend className="font-display text-lg font-bold">{t("worldempire.setup.map")}</legend>
        <div className="mt-1.5 grid grid-cols-3 gap-1.5">
          {MAP_IDS.map((id) => (
            <button key={id} type="button" aria-pressed={id === mapId} onClick={() => { setFresh(null); onMap(id); }}
              className="relative min-h-11 rounded-xl bg-muted px-1 text-[15px] font-semibold text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-pressed:bg-primary aria-pressed:text-primary-foreground">
              {t(`worldempire.mapName.${id}`)}
              {!practice && save.slots[id] && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-amber-400 ring-2 ring-card"><span className="sr-only">{t("worldempire.setup.saved")}</span></span>}
            </button>
          ))}
        </div>
        <p className="mt-2 text-sm leading-snug text-muted-foreground">
          {t("worldempire.setup.facts", { countries: map.countries.length, rivals: map.rivals, length: t(`worldempire.length.${mapId}`), goal: goalCount(mapId) })}
          {record?.bestTurns != null && ` ${t("worldempire.setup.record", { wins: record.wins, turns: record.bestTurns })}`}
        </p>
      </fieldset>

      {slot && fresh !== mapId ? (
        <div className="mt-3">
          <p className="text-[15px] leading-snug">{t("worldempire.setup.resumeInfo", { home: name(slot.home), turn: slot.turn, held, goal: goalCount(mapId), difficulty: t(`difficulty.${slot.difficulty}`) })}</p>
          <Button size="lg" className="mt-3 w-full" onClick={onResume}><Play className="h-5 w-5 fill-current" aria-hidden />{t("worldempire.setup.resume")}</Button>
          <Button variant="ghost" className="mt-1 w-full" onClick={() => setConfirming(true)}>{t("worldempire.setup.new")}</Button>
        </div>
      ) : (
        <div className="mt-3">
          <p className="font-display text-lg font-bold">{t("worldempire.setup.home")}</p>
          <div className="mt-1.5 flex items-center gap-2">
            <button type="button" onClick={() => setChoosing(true)} className="flex min-h-13 min-w-0 flex-1 items-center gap-3 rounded-xl border border-border bg-background px-3 py-2 text-left hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary">
              <FlagImage code={countryOf(home).flag} className="h-8 shrink-0 rounded-md" />
              <span className="min-w-0 flex-1 text-[17px] font-bold leading-tight">{name(home)}</span>
              <span className="shrink-0 text-sm font-semibold text-primary">{t("worldempire.setup.choose")}</span>
            </button>
            <Button variant="secondary" size="icon" aria-label={t("worldempire.setup.random")} title={t("worldempire.setup.random")} onClick={onRandom}><Dices className="h-5 w-5" aria-hidden /></Button>
          </div>
          <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">{t(practice ? "worldempire.setup.practice" : "worldempire.setup.homeHint")}</p>
          <Button size="lg" className="mt-3 w-full" onClick={onStart}><Play className="h-5 w-5 fill-current" aria-hidden />{t("worldempire.setup.start")}</Button>
        </div>
      )}

      <Modal game="world-empire" open={choosing} onClose={() => setChoosing(false)} title={t("worldempire.setup.home")}>
        <label className="flex min-h-11 items-center gap-2 rounded-xl border border-border bg-background px-3 focus-within:outline-2 focus-within:outline-primary">
          <Search className="h-4 w-4 text-muted-foreground" aria-hidden />
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t("worldempire.setup.search")} aria-label={t("worldempire.setup.search")} className="min-w-0 flex-1 bg-transparent py-2 text-base !outline-none" />
        </label>
        <ul className="mt-2 h-[50dvh] overflow-y-auto overscroll-contain">
          {list.map((c) => (
            <li key={c.cca3}>
              <button type="button" aria-pressed={c.cca3 === home} onClick={() => { onHome(c.cca3); setChoosing(false); setQuery(""); }} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left font-medium hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary aria-pressed:bg-primary/10 aria-pressed:text-primary">
                <span className="flex w-10 shrink-0 justify-center"><FlagImage code={c.flag} rounded={false} className="h-6" /></span>{countryName(c, locale)}
              </button>
            </li>
          ))}
          {!list.length && <li className="p-3 text-sm text-muted-foreground">{t("worldempire.setup.none")}</li>}
        </ul>
      </Modal>
      <Modal game="world-empire" open={confirming} onClose={() => setConfirming(false)} title={t("worldempire.setup.replaceTitle")}>
        <p className="text-[15px] leading-relaxed">{t("worldempire.setup.replaceText", { held, turn: slot?.turn ?? 1 })}</p>
        <div className="mt-5 flex flex-col gap-2">
          <Button variant="danger" onClick={() => { setConfirming(false); setFresh(mapId); }}>{t("worldempire.setup.replaceYes")}</Button>
          <Button variant="secondary" data-autofocus onClick={() => setConfirming(false)}>{t("worldempire.setup.replaceNo")}</Button>
        </div>
      </Modal>
    </div>
  );
}
