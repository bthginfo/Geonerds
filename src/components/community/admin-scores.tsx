"use client";

import { useEffect, useState } from "react";
import { Check, EyeOff, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { formatNumber } from "@/lib/utils";

interface AdminScore { id: string; name: string; gameId: string; difficulty: string | null; mode: string | null; score: number; correct: number; total: number; durationMs: number; createdAt: string; reason: string | null }
type View = "held" | "top" | "hidden";

const VIEWS: Record<View, { de: string; en: string }> = {
  held: { de: "Zu prüfen", en: "To review" }, top: { de: "Bestenliste", en: "Leaderboard" }, hidden: { de: "Ausgeblendet", en: "Hidden" },
};
const REASONS: Record<string, { de: string; en: string }> = {
  no_ticket: { de: "Kein Startbeleg: alte Seite im Browser, beim Start offline oder direkt gesendet", en: "No start ticket: old page in the browser, offline at the start, or sent directly" },
  too_long: { de: "Spielzeit länger als seit dem Start vergangen", en: "Play time longer than the time since the start" },
  overlap: { de: "Mehr Spielzeit gemeldet, als Zeit vergangen ist", en: "More play time reported than time has passed" },
  score: { de: "Mehr Punkte, als das Spiel hergibt", en: "More points than the game can give" },
  rounds: { de: "Mehr Fragen, als das Spiel hat", en: "More questions than the game has" },
  speed: { de: "Schneller, als ein Mensch antworten kann", en: "Faster than a person can answer" },
};

/** Private: decide about results the server would not show on its own, and take entries off the leaderboard. */
export function AdminScores() {
  const { t, locale } = useT();
  const de = locale === "de", lang = de ? "de" : "en";
  const [view, setView] = useState<View>("held");
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<{ held: number; scores: AdminScore[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetch(`/api/admin/scores?view=${view}`, { cache: "no-store", signal: controller.signal })
      .then((response) => response.ok ? response.json() as Promise<{ held: number; scores: AdminScore[] }> : Promise.reject(new Error(String(response.status))))
      .then(setData)
      .catch((error: Error) => { if (error.name !== "AbortError") setFailed(true); });
    return () => controller.abort();
  }, [view, reload]);

  async function decide(id: string, action: "show" | "hide") {
    if (busy) return;
    setBusy(id);
    try {
      const response = await fetch("/api/admin/scores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, action }) });
      if (!response.ok) throw new Error(String(response.status));
      setReload((n) => n + 1);
    } catch { setFailed(true); }
    finally { setBusy(null); }
  }

  return (
    <section className="geo-surface mb-8 p-4 sm:p-5" aria-labelledby="admin-scores">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="admin-scores" className="flex items-center gap-2 text-lg font-bold"><ShieldCheck className="h-5 w-5 text-primary" aria-hidden />{de ? "Ergebnisse prüfen" : "Review results"}</h2>
        <div className="geo-segmented">
          {(Object.keys(VIEWS) as View[]).map((id) => <button key={id} type="button" aria-pressed={view === id} onClick={() => { setData(null); setView(id); }} className="geo-segment min-h-9 px-3 text-xs">{VIEWS[id][lang]}{id === "held" && data?.held ? ` (${data.held})` : ""}</button>)}
        </div>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{de ? "Auffällige Ergebnisse stehen erst nach deiner Freigabe in der Bestenliste." : "Unusual results appear on the leaderboard only after you approve them."}</p>
      {failed && <p role="alert" className="mt-4 text-sm text-danger">{de ? "Das hat nicht geklappt. Lade die Seite neu und versuch es noch einmal." : "That didn't work. Reload the page and try again."}</p>}
      {!data ? !failed && <p className="mt-4 flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" aria-hidden />{t("common.loading")}</p>
        : data.scores.length === 0 ? <p className="mt-4 text-sm text-muted-foreground">{de ? "Hier ist gerade nichts." : "Nothing here right now."}</p>
        : <ul className="mt-3 max-h-[480px] divide-y divide-border overflow-y-auto">
          {data.scores.map((row) => {
            const key = `games.${row.gameId}.name`, game = t(key) === key ? row.gameId : t(key);
            return (
              <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 text-sm">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="break-words font-semibold">{row.name} · {game}: <span className="tabular-nums">{formatNumber(row.score, locale)}</span></p>
                  <p className="text-xs text-muted-foreground">{de ? `${row.correct} von ${row.total} richtig` : `${row.correct} of ${row.total} right`}, {formatNumber(Math.round(row.durationMs / 1000), locale)} s{row.difficulty ? `, ${t(`difficulty.${row.difficulty}`)}` : ""}, {new Date(row.createdAt).toLocaleString(de ? "de-DE" : "en-US", { dateStyle: "short", timeStyle: "short" })}</p>
                  {row.reason && <p className="mt-0.5 text-xs font-medium">{REASONS[row.reason]?.[lang] ?? row.reason}</p>}
                </div>
                <div className="flex gap-2">
                  {view !== "top" && <Button size="sm" variant="secondary" disabled={busy !== null} onClick={() => void decide(row.id, "show")}><Check className="h-4 w-4" aria-hidden />{de ? "Anzeigen" : "Show"}</Button>}
                  {view !== "hidden" && <Button size="sm" variant="outline" disabled={busy !== null} onClick={() => void decide(row.id, "hide")}><EyeOff className="h-4 w-4" aria-hidden />{de ? "Ausblenden" : "Hide"}</Button>}
                </div>
              </li>
            );
          })}
        </ul>}
    </section>
  );
}
