"use client";

import { useState } from "react";
import { ArrowLeft, BrickWall, CircleSlash2, Coins, Flag, Heart, Landmark, MapPin, Search, Shapes, Shield, Spline, Swords, Waves, type LucideIcon } from "lucide-react";
import { countryName } from "@/data/countries";
import { useT } from "@/i18n/I18nProvider";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Crest } from "./crest";
import { MAX_HEARTS, PLAYER, canBuy, countriesOf, perkCost, targetsOf, topicsFor, type Campaign, type Move, type Perk } from "./engine";
import { countryOf, incomeOf } from "./maps";
import type { QuestionType } from "./questions";

const TOPIC_ICON: Record<QuestionType, LucideIcon> = { flag: Flag, capital: Landmark, outline: Shapes, borders: Spline, notBorders: Spline, location: MapPin };
const PERKS: { id: Perk; icon: LucideIcon }[] = [{ id: "heart", icon: Heart }, { id: "fifty", icon: CircleSlash2 }, { id: "spy", icon: Search }, { id: "shield", icon: Shield }];
type Tab = "targets" | "shop" | "rivals";

export function useReport(campaign: Campaign | null) {
  const { t, locale } = useT();
  return (move: Move): string => {
    const empire = (by: number) => (by <= PLAYER || !campaign ? t("worldempire.you") : t(`worldempire.rival.${campaign.rivals[by - 1].id}`));
    const country = countryName(countryOf(move.to), locale);
    const key = move.previous === PLAYER && move.blocked ? "shield" : !move.success ? "fails" : move.previous > 0 ? "takes" : "claims";
    return t(`worldempire.report.${key}`, { empire: empire(move.by), country, other: empire(move.previous) });
  };
}

function Topics({ types }: { types: QuestionType[] }) {
  const { t } = useT();
  return <span className="flex flex-wrap gap-1">{types.map((type, i) => {
    const Icon = TOPIC_ICON[type];
    return <span key={i} className="inline-flex items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-[13px] font-medium"><Icon className="h-3.5 w-3.5" aria-hidden />{t(`worldempire.topic.${type}`)}</span>;
  })}</span>;
}

/** Answers needed, as pips plus text for screen readers. */
function Strength({ need, fortified }: { need: number; fortified: boolean }) {
  const { t } = useT();
  return (
    <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold tabular-nums">
      {fortified && <BrickWall className="h-3.5 w-3.5 text-danger" aria-label={t("worldempire.orders.fortified")} />}
      <span aria-hidden className="flex gap-0.5">{Array.from({ length: need }, (_, i) => <span key={i} className="h-3 w-1.5 rounded-sm bg-foreground/75" />)}</span>
      <span className="text-muted-foreground">{t(need === 1 ? "worldempire.orders.needsOne" : "worldempire.orders.needs", { n: need })}</span>
    </span>
  );
}

export function OrdersPanel({ campaign, selected, report, notice, busy, onSelect, onChallenge, onBuy, onEndTurn }: {
  campaign: Campaign; selected: string | null; report: Move[] | null; notice: string | null; busy: boolean;
  onSelect: (code: string | null) => void; onChallenge: (code: string) => void; onBuy: (perk: Perk, country?: string) => void; onEndTurn: () => void;
}) {
  const { t, locale } = useT();
  const [tab, setTab] = useState<Tab>("targets");
  const describe = useReport(campaign);
  const targets = targetsOf(campaign);
  const spied = campaign.spyTurn === campaign.turn;
  const name = (code: string) => countryName(countryOf(code), locale);
  const target = targets.find((entry) => entry.cca3 === selected);
  const owner = selected ? campaign.owner[selected] : null;
  const ownSelected = selected && owner === PLAYER ? selected : null;
  const empireLabel = (by: number) => (by > 0 ? t("worldempire.orders.heldBy", { empire: t(`worldempire.rival.${campaign.rivals[by - 1].id}`) }) : t("worldempire.orders.neutral"));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex items-center gap-2">
        <div className="geo-segmented !grid min-w-0 flex-1 grid-cols-3">
          {(["targets", "shop", "rivals"] as const).map((id) => (
            <button key={id} type="button" aria-pressed={tab === id} onClick={() => { setTab(id); if (id !== "shop") onSelect(null); }} className="geo-segment min-w-0 !px-0.5 text-[13px] font-semibold">{t(`worldempire.tab.${id}`)}</button>
          ))}
        </div>
        <Button variant={campaign.orders > 0 ? "outline" : "primary"} className="shrink-0 px-3 text-[13px] max-[359px]:max-w-[86px] max-[359px]:px-2" disabled={busy} onClick={onEndTurn}>{t("worldempire.orders.end")}</Button>
      </div>
      <p role="status" className={cn("mt-2 min-h-5 text-sm leading-snug", notice ? "font-semibold text-foreground" : "text-muted-foreground")}>
        {notice ?? (campaign.orders > 0 ? t("worldempire.orders.left", { n: campaign.orders }) : t("worldempire.orders.none"))}
      </p>

      <div className="-mx-1 mt-2 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-1">
        {tab === "targets" && selected && (
          <div className="rounded-2xl bg-muted/50 p-3">
            <div className="flex items-start gap-2">
              <button type="button" onClick={() => onSelect(null)} aria-label={t("worldempire.orders.back")} className="-ml-1 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-muted focus-visible:outline-2 focus-visible:outline-primary"><ArrowLeft className="h-5 w-5" aria-hidden /></button>
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-2xl font-bold leading-tight">{name(selected)}</h2>
                <p className="mt-0.5 text-sm leading-snug text-muted-foreground">
                  {ownSelected ? t(selected === campaign.home ? "worldempire.orders.home" : "worldempire.orders.yours") : empireLabel(owner ?? -1)}
                  {" "}{t("worldempire.orders.income", { n: incomeOf(selected) })}
                </p>
                {!ownSelected && !target && <p className="mt-1 text-[13px] font-medium">{t("worldempire.orders.far")}</p>}
                {target && <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <Strength need={target.need} fortified={target.fortified} />
                  {target.sea && <span className="inline-flex items-center gap-1 text-[13px] text-muted-foreground"><Waves className="h-3.5 w-3.5" aria-hidden />{t("worldempire.orders.sea")}</span>}
                  {spied && <Topics types={topicsFor(campaign, target.cca3)} />}
                </div>}
                {ownSelected && campaign.shields.includes(ownSelected) && <p className="mt-1 text-[13px] font-medium">{t("worldempire.orders.shielded")}</p>}
              </div>
            </div>
            {target && <Button size="lg" className="mt-3 w-full" disabled={busy || campaign.orders < 1} onClick={() => onChallenge(target.cca3)}><Swords className="h-5 w-5" aria-hidden />{t("worldempire.orders.challenge")}</Button>}
            {ownSelected && !campaign.shields.includes(ownSelected) && <Button variant="secondary" className="mt-3 w-full bg-card" disabled={!canBuy(campaign, "shield", ownSelected)} onClick={() => onBuy("shield", ownSelected)}><Shield className="h-4 w-4" aria-hidden />{t("worldempire.orders.shield", { cost: perkCost(campaign, "shield") })}</Button>}
          </div>
        )}
        {tab === "targets" && !selected && (
          <ul className="divide-y divide-border/60">
            {targets.map((entry) => (
              <li key={entry.cca3}>
                <button type="button" onClick={() => onSelect(entry.cca3)} className="flex min-h-[52px] w-full items-center gap-2.5 rounded-xl px-1.5 py-1.5 text-left hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary">
                  {entry.owner > 0 ? <Crest id={campaign.rivals[entry.owner - 1].id} /> : <span aria-hidden className="mx-[5px] h-3.5 w-3.5 shrink-0 rounded-full border-2 border-muted-foreground/50" />}
                  <span className="min-w-0 flex-1">
                    <span className="block text-base font-semibold leading-tight">{name(entry.cca3)}</span>
                    {spied ? <span className="mt-1 block"><Topics types={topicsFor(campaign, entry.cca3)} /></span> : entry.owner > 0 && <span className="block text-[13px] leading-tight text-muted-foreground">{empireLabel(entry.owner)}</span>}
                  </span>
                  <Strength need={entry.need} fortified={entry.fortified} />
                </button>
              </li>
            ))}
          </ul>
        )}
        {tab === "shop" && (
          <ul className="divide-y divide-border/60">
            {PERKS.map(({ id, icon: Icon }) => {
              const country = id === "shield" ? ownSelected ?? (campaign.shields.includes(campaign.home) ? undefined : campaign.home) : undefined;
              const cost = perkCost(campaign, id);
              const state = id === "heart" && campaign.hearts >= MAX_HEARTS ? "full" : (id === "spy" && spied) || (id === "shield" && country && campaign.shields.includes(country)) ? "active" : null;
              return (
                <li key={id} className="flex items-center gap-3 py-2">
                  <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-[15px] font-semibold leading-tight">{t(`worldempire.perk.${id}`)}</p>
                    <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{id === "shield" && !country ? t("worldempire.perk.shield.none") : t(`worldempire.perk.${id}.desc`, { max: MAX_HEARTS, n: campaign.fifty, country: country ? name(country) : "" })}</p>
                  </div>
                  <Button variant="secondary" className="min-w-[4.75rem] shrink-0 px-3 tabular-nums" disabled={busy || !canBuy(campaign, id, country)} aria-label={state ? undefined : t("worldempire.perk.buy", { perk: t(`worldempire.perk.${id}`), cost })} onClick={() => onBuy(id, country)}>
                    {state ? t(`worldempire.perk.${state}`) : <><Coins className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden />{cost}</>}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
        {tab === "rivals" && <>
          <ul className="space-y-2.5">
            {campaign.rivals.map((rival, index) => (
              <li key={rival.id} className={cn("flex items-center gap-3", !rival.alive && "opacity-60")}>
                <Crest id={rival.id} className="h-9 w-9" />
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-semibold leading-tight">{t(`worldempire.rival.${rival.id}`)}</p>
                  <p className="mt-0.5 text-[13px] leading-snug text-muted-foreground">{t(`worldempire.persona.${rival.persona}`)}</p>
                </div>
                <span className="shrink-0 text-[13px] font-semibold tabular-nums">{rival.alive ? t("worldempire.rivals.count", { n: countriesOf(campaign, index + 1).length }) : t("worldempire.rivals.gone")}</span>
              </li>
            ))}
          </ul>
          {report && <>
            <h3 className="mt-4 text-[15px] font-bold">{t("worldempire.rivals.last")}</h3>
            <ul className="mt-1 space-y-1 text-sm leading-snug text-muted-foreground">{report.length ? report.map((move, i) => <li key={i}>{describe(move)}</li>) : <li>{t("worldempire.rivals.quiet")}</li>}</ul>
          </>}
        </>}
      </div>
    </div>
  );
}
