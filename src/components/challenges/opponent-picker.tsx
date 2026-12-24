"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";
import { apiGeoChallengeUsers, type GeoChallengeUser } from "@/lib/challenge-online";
import type { Locale } from "@/lib/types";
import { cn } from "@/lib/utils";
import { useAuth } from "@/store/auth";

type DirectoryError = { code: string; cursor: string | null; retryAfter?: number };
type PickerProps = { value: string; onChange: (name: string) => void; disabled?: boolean };

function directoryErrorMessage(error: DirectoryError, locale: Locale) {
  if (error.code === "unauthorized") return locale === "de" ? "Bitte melde dich erneut an, um die Spielerliste zu laden." : "Sign in again to load the player list.";
  if (error.code === "rate_limited") {
    if (error.retryAfter && Number.isFinite(error.retryAfter)) {
      const seconds = Math.max(1, Math.ceil(error.retryAfter));
      return locale === "de" ? `Bitte warte ${seconds} Sekunden, bevor du die Spielerliste erneut lädst.` : `Please wait ${seconds} seconds before loading the player list again.`;
    }
    return locale === "de" ? "Die Spielerliste wurde zu oft abgerufen. Bitte warte kurz und versuche es erneut." : "The player list was requested too often. Wait a moment and try again.";
  }
  if (error.code === "invalid_request") return locale === "de" ? "Prüfe deine Suche. Sie darf höchstens 20 Zeichen enthalten." : "Check your search. It can contain up to 20 characters.";
  if (error.code === "not_configured") return locale === "de" ? "Die Spielerliste ist derzeit nicht verfügbar." : "The player list is currently unavailable.";
  if (error.code === "network_error") return locale === "de" ? "Die Spielerliste konnte nicht geladen werden. Prüfe deine Verbindung." : "Could not load the player list. Check your connection.";
  return locale === "de" ? "Die Spielerliste konnte nicht geladen werden. Bitte versuche es erneut." : "Could not load the player list. Please try again.";
}

/** One field for the opponent's name. While it is being filled in, matching players stand below it. */
export function OpponentPicker(props: PickerProps) {
  const user = useAuth((state) => state.user);
  // A different account gets fresh directory state, even without a page navigation.
  return <OpponentField key={user?.id ?? "signed-out"} {...props} userId={user?.id} selfName={user?.name} />;
}

function OpponentField({ value, onChange, disabled = false, userId, selfName }: PickerProps & { userId?: string; selfName?: string }) {
  const { locale } = useT();
  const de = locale === "de";
  const id = useId();
  const [chosen, setPicked] = useState(Boolean(value));
  const picked = chosen && Boolean(value);
  const [players, setPlayers] = useState<GeoChallengeUser[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState<"initial" | "more" | null>(null);
  const [error, setError] = useState<DirectoryError | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searched = useRef("");

  function cancelPending() {
    controllerRef.current?.abort();
    controllerRef.current = null;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }

  async function loadPlayers(query: string, cursor: string | null) {
    if (!userId) return;
    cancelPending();
    const controller = new AbortController();
    controllerRef.current = controller;
    searched.current = query;
    setLoading(cursor ? "more" : "initial");
    setError(null);
    const isCurrent = () => !controller.signal.aborted && useAuth.getState().user?.id === userId;
    try {
      const result = await apiGeoChallengeUsers({ query, cursor, signal: controller.signal });
      if (!isCurrent()) return;
      if (result.error || !result.configured) {
        setError({ code: result.error ?? "not_configured", cursor, retryAfter: result.retryAfter });
        if (result.error === "unauthorized") void useAuth.getState().refresh().catch(() => undefined);
        return;
      }
      setPlayers((previous) => {
        const combined = cursor ? [...previous] : [];
        const seen = new Set(combined.map((player) => player.name));
        for (const player of result.users) {
          if (seen.has(player.name) || player.name.toLocaleLowerCase() === selfName?.toLocaleLowerCase()) continue;
          seen.add(player.name);
          combined.push(player);
        }
        return combined;
      });
      setNextCursor(result.nextCursor);
    } catch {
      if (isCurrent()) setError({ code: "network_error", cursor });
    } finally {
      if (isCurrent()) {
        controllerRef.current = null;
        setLoading(null);
      }
    }
  }

  // The first players show as soon as the field does.
  useEffect(() => {
    if (!value) timer.current = setTimeout(() => void loadPlayers("", null), 0);
    return cancelPending;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function type(next: string) {
    cancelPending();
    setPicked(false);
    onChange(next);
    setLoading("initial");
    timer.current = setTimeout(() => void loadPlayers(next.trim(), null), 280);
  }

  function pick(name: string) {
    if (disabled) return;
    cancelPending();
    setLoading(null);
    onChange(name);
    setPicked(true);
    field.current?.focus();
  }

  const nobody = !loading && !error && !players.length;
  return <div className="min-w-0">
    <label htmlFor={`${id}-opponent`} className="block text-[15px] font-semibold">{de ? "Benutzername deines Gegenübers" : "Your opponent’s username"}</label>
    <div className="relative mt-2">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        ref={field}
        id={`${id}-opponent`}
        name="opponentName"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        enterKeyHint="search"
        required
        minLength={2}
        maxLength={20}
        disabled={disabled}
        value={value}
        onChange={(event) => type(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter" || picked || !players.length) return;
          event.preventDefault();
          pick((players.find((player) => player.name.toLocaleLowerCase() === value.trim().toLocaleLowerCase()) ?? players[0]).name);
        }}
        aria-describedby={`${id}-status`}
        className="geo-control w-full min-w-0 pl-10 pr-10"
        placeholder={de ? "Name suchen" : "Search for a name"}
      />
      {loading ? <Loader2 aria-hidden="true" className="absolute right-3.5 top-1/2 -mt-2 h-4 w-4 animate-spin text-muted-foreground" />
        : picked && <Check aria-hidden="true" strokeWidth={3} className="absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-success" />}
    </div>
    <p id={`${id}-status`} role="status" className={cn("text-[13px] leading-snug text-muted-foreground", picked || nobody ? "mt-2" : "sr-only")}>
      {picked ? (de ? "Ausgewählt. Die Einladung schickst du unten ab." : "Selected. Send the invitation below.")
        : loading ? (de ? "Spieler werden geladen" : "Loading players")
          : nobody ? (value ? (de ? "Kein Konto mit diesem Namen." : "No account with this name.") : (de ? "Noch keine anderen Konten." : "No other accounts yet."))
            : error ? "" : (de ? `${players.length} Spieler gefunden` : `${players.length} players found`)}
    </p>

    {!picked && players.length > 0 && !error && <ul aria-label={de ? "Spieler" : "Players"} aria-busy={loading !== null} className={cn("mt-2 max-h-[17rem] overflow-y-auto overscroll-contain rounded-2xl bg-muted/60 p-1.5 transition-opacity", loading === "initial" && "opacity-50")}>
      {players.map((player) => <li key={player.name}>
        <button type="button" disabled={disabled || loading === "initial"} onClick={() => pick(player.name)} className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left transition-colors hover:bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring">
          <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-card text-sm font-bold text-muted-foreground">{Array.from(player.name.trim())[0]?.toLocaleUpperCase(locale)}</span>
          <span className="min-w-0 flex-1 text-[15px] font-semibold [overflow-wrap:anywhere]">{player.name}</span>
        </button>
      </li>)}
      {nextCursor && <li><Button type="button" variant="ghost" disabled={disabled || loading !== null} onClick={() => void loadPlayers(searched.current, nextCursor)} className="w-full text-primary">{loading === "more" ? (de ? "Wird geladen…" : "Loading…") : (de ? "Mehr anzeigen" : "Show more")}</Button></li>}
    </ul>}
    {error && <div className="mt-2 rounded-xl bg-danger/10 p-3">
      <p role="alert" className="text-sm leading-snug text-danger">{directoryErrorMessage(error, locale)}</p>
      <p className="mt-1.5 text-[13px] leading-snug text-muted-foreground">{de ? "Du kannst den Namen trotzdem eintragen." : "You can still enter the name."}</p>
      <Button type="button" variant="outline" disabled={disabled || loading !== null} onClick={() => void loadPlayers(searched.current, error.cursor)} className="mt-2 w-full">{de ? "Erneut laden" : "Try again"}</Button>
    </div>}
  </div>;
}
