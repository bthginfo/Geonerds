import { useEffect, useMemo, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { ArrowRight, Bot, Check, Copy, Flag, Loader2, QrCode, Share2, Swords, Users, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { shareText } from "@/games/puzzle-kit";
import { useT } from "@/i18n/I18nProvider";
import { cn } from "@/lib/utils";
import { validateName } from "@/lib/validate";
import { useAuth } from "@/store/auth";
import { Arena, type ArenaHandle } from "./arena";
import { DUEL_LENGTH, ROOM_LENGTH, normalizeRoom, type BotStrength } from "./engine";
import type { DuelPlayer } from "./protocol";
import { qrCode, qrPath } from "./qr";

const NAME_KEY = "geonerds-duel-name";
const ERRORS = { invalid_name: "speedduel.errInvalidName", room_not_found: "speedduel.errRoom", rate_limited: "speedduel.errRate", offline: "speedduel.errOffline", network: "speedduel.errNetwork" } as const;
const PANEL = "rounded-3xl bg-card shadow-[0_6px_22px_-12px_oklch(0.2_0.02_255/.3)] dark:border dark:border-border dark:shadow-none";
const CHOICE = "flex min-h-11 items-center rounded-2xl bg-primary/10 px-2 text-[15px] font-semibold text-primary transition-[background-color,transform] hover:bg-primary/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring active:scale-[.98] motion-reduce:active:scale-100 lg:text-base";
const FIELD = "min-h-11 min-w-0 rounded-xl border-2 border-border bg-background px-3 text-base font-semibold outline-none placeholder:font-normal placeholder:text-muted-foreground focus-visible:border-primary aria-invalid:border-danger";

function readName(): string { try { return validateName(localStorage.getItem(NAME_KEY)) ?? ""; } catch { return ""; } }
export function readRoom(): string { try { return normalizeRoom(new URLSearchParams(window.location.search).get("room")) ?? ""; } catch { return ""; } }

/** Two teams that tug back and forth while nobody plays. */
function Stage({ label, className }: { label: string; className?: string }) {
  const still = Boolean(useReducedMotion());
  const arena = useRef<ArenaHandle>(null);
  const [position, setPosition] = useState(0);
  useEffect(() => {
    if (still) return;
    let mine = false;
    const timer = setInterval(() => { mine = !mine; arena.current?.tug(mine ? "me" : "rival", 0.45); setPosition(mine ? 6 : -6); }, 1700);
    return () => clearInterval(timer);
  }, [still]);
  return <div className={cn("overflow-hidden rounded-3xl shadow-lg ring-1 ring-black/10 dark:ring-white/10", className)}><Arena ref={arena} position={position} finale={null} rival="human" reducedMotion={still} label={label} /></div>;
}

/** Strength of the bot as rising bars. */
function Bars({ count }: { count: number }) {
  return <span aria-hidden className="flex h-4 items-end gap-[3px]">{[7, 11, 16].map((height, i) => <span key={height} className={cn("w-1.5 rounded-sm", i < count ? "bg-primary" : "bg-muted-foreground/25")} style={{ height }} />)}</span>;
}

export function Lobby({ error, invited, tried, onFind, onHost, onJoin, onBot }: {
  error?: keyof typeof ERRORS;
  /** Code of the room whose link brought the player here. */
  invited: string;
  /** Code typed before, to put a slip right. */
  tried: string;
  onFind: (me: DuelPlayer) => void; onHost: (me: DuelPlayer) => void; onJoin: (me: DuelPlayer, code: string) => void; onBot: (strength: BotStrength, me: DuelPlayer) => void;
}) {
  const { t, locale } = useT();
  const de = locale === "de";
  const user = useAuth((s) => s.user);
  const [name, setName] = useState(readName);
  const [code, setCode] = useState(tried);
  const [problem, setProblem] = useState(false);
  const field = useRef<HTMLInputElement>(null);

  function withPlayer(go: (me: DuelPlayer) => void) {
    if (user) { go({ name: user.name, guest: false }); return; }
    const trimmed = name.trim(), valid = trimmed ? validateName(trimmed) : "";
    if (valid === null) { setProblem(true); field.current?.focus(); return; }
    try { if (valid) localStorage.setItem(NAME_KEY, valid); else localStorage.removeItem(NAME_KEY); } catch { /* The name simply is not remembered. */ }
    go({ name: valid, guest: true });
  }
  const join = () => { const room = normalizeRoom(code); if (room) withPlayer((me) => onJoin(me, room)); };

  return (
    <div className="play-stage sm:max-lg:portrait:justify-center sm:max-lg:landscape:grid! sm:max-lg:landscape:max-w-[58rem]! sm:max-lg:landscape:grid-cols-[1fr_1.3fr] sm:max-lg:landscape:items-start sm:max-lg:landscape:gap-6">
      <div className="lg:flex lg:flex-col">
        <Stage label={de ? "Zwei Teams beim Tauziehen" : "Two teams at a tug of war"} className={cn("h-[clamp(84px,15.4dvh,210px)] sm:max-lg:landscape:h-28 max-sm:[@media(max-height:655px)]:hidden lg:h-[21rem]", (error || invited) && "max-sm:hidden")} />
        <h2 className="mt-3 text-center font-display text-2xl font-bold leading-tight lg:mt-6 lg:text-left lg:text-5xl">{t("speedduel.menuTitle")}</h2>
        <ul className="mt-1.5 flex flex-wrap justify-center gap-x-2.5 gap-y-1 text-xs font-medium text-muted-foreground min-[380px]:gap-x-4 min-[380px]:text-[13px] lg:mt-4 lg:justify-start lg:gap-x-7 lg:text-lg">
          {([[Zap, de ? "Schneller wissen" : "Know it faster"], [Swords, de ? "Stärker ziehen" : "Pull harder"], [Flag, de ? `${DUEL_LENGTH} Fragen` : `${DUEL_LENGTH} questions`]] as const).map(([Icon, text]) => (
            <li key={text} className="flex items-center gap-1.5 lg:gap-2.5"><Icon className="h-4 w-4 text-primary lg:h-6 lg:w-6" aria-hidden />{text}</li>
          ))}
        </ul>
      </div>
      <div className="mt-3 flex flex-1 flex-col gap-2.5 sm:max-lg:portrait:flex-none sm:max-lg:landscape:mt-0 lg:mt-0 lg:gap-4">
        {error && <p role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 px-4 py-2.5 text-sm font-medium leading-snug">{t(ERRORS[error])}</p>}
        {invited ? (
          <section className={cn(PANEL, "border-2 border-primary p-4 text-center dark:border-primary")}>
            <p className="text-[15px] font-medium leading-snug">{t("speedduel.invited")}</p>
            <p className="my-1 font-mono text-3xl font-bold tracking-[0.2em]">{invited}</p>
            <Button size="lg" className="w-full" onClick={() => withPlayer((me) => onJoin(me, invited))}><Swords className="h-5 w-5" aria-hidden />{t("speedduel.join")}</Button>
          </section>
        ) : (
          <div className="text-center">
            <Button size="lg" className="min-h-14 w-full rounded-2xl text-lg" onClick={() => withPlayer(onFind)}><Swords className="h-5 w-5" aria-hidden />{t("speedduel.find")}</Button>
            <p className="mt-1.5 text-[13px] leading-tight text-muted-foreground lg:text-sm">{t("speedduel.findHint")}</p>
          </div>
        )}
        <div className="grid max-h-80 flex-1 grid-cols-2 gap-2.5 lg:max-h-none lg:flex-none lg:gap-4">
          <section aria-labelledby="duel-friends" className={cn(PANEL, "flex flex-col gap-2 p-3 lg:p-5")}>
            <h3 id="duel-friends" className="flex items-center gap-2 font-display text-lg font-bold leading-tight lg:text-xl"><Users className="h-5 w-5 shrink-0 text-primary" aria-hidden />{de ? "Mit Freunden" : "With a friend"}</h3>
            <button type="button" onClick={() => withPlayer(onHost)} className={cn(CHOICE, "flex-[2] flex-col justify-center gap-1.5 py-2 text-base")}><QrCode className="h-7 w-7 shrink-0 lg:h-9 lg:w-9" aria-hidden />{de ? "Einladen" : "Invite"}</button>
            {invited
              ? <button type="button" onClick={() => withPlayer(onFind)} className={cn(CHOICE, "min-h-11 justify-center")}>{t("speedduel.find")}</button>
              : <form className="flex gap-1.5" onSubmit={(event) => { event.preventDefault(); join(); }}>
                <input
                  value={code} onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, ROOM_LENGTH))} placeholder="Code" aria-label={t("speedduel.roomCode")}
                  autoCapitalize="characters" autoComplete="off" spellCheck={false} className={cn(FIELD, "w-full flex-1 px-2.5 font-mono tracking-widest placeholder:font-sans placeholder:tracking-normal")}
                />
                <Button type="submit" variant={normalizeRoom(code) ? "primary" : "secondary"} size="icon" className="shrink-0" disabled={!normalizeRoom(code)} aria-label={t("speedduel.join")}><ArrowRight className="h-5 w-5" aria-hidden /></Button>
              </form>}
          </section>
          <section aria-labelledby="duel-bot" className={cn(PANEL, "flex flex-col gap-2 p-3 lg:p-5")}>
            <h3 id="duel-bot" className="flex items-center gap-2 font-display text-lg font-bold leading-tight lg:text-xl"><Bot className="h-5 w-5 shrink-0 text-primary" aria-hidden />{de ? "Gegen den Bot" : "Against the bot"}</h3>
            {(["easy", "medium", "hard"] as const).map((level, i) => (
              <button key={level} type="button" className={cn(CHOICE, "flex-1 justify-between px-3.5")} onClick={() => withPlayer((me) => onBot(level, me))}>{t(`speedduel.${level}`)}<Bars count={i + 1} /></button>
            ))}
          </section>
        </div>
        <div>
          {user ? <p className="text-center text-sm font-semibold lg:text-left">{t("speedduel.playingAs", { name: user.name })}</p> : (
            <div className="flex items-center gap-3">
              <label htmlFor="duel-name" className="shrink-0 text-sm font-semibold">{de ? "Dein Name" : "Your name"}</label>
              <input id="duel-name" ref={field} value={name} maxLength={20} autoComplete="nickname" placeholder={t("speedduel.guest")} aria-invalid={problem} aria-describedby="duel-name-hint" onChange={(event) => { setName(event.target.value); setProblem(false); }} className={cn(FIELD, "flex-1")} />
            </div>
          )}
          {problem && <p role="alert" className="mt-1.5 text-xs font-semibold leading-snug text-danger">{t("speedduel.errInvalidName")}</p>}
          <p id="duel-name-hint" className="mt-1.5 text-xs leading-snug text-muted-foreground">{t("speedduel.recordNote")}</p>
        </div>
      </div>
    </div>
  );
}

/** Looking for a live rival: a bar that fills until a recording or the bot steps in. */
export function Searching({ onCancel }: { onCancel: () => void }) {
  const { t, locale } = useT();
  return (
    <div className="play-stage justify-center text-center lg:flex! lg:flex-col lg:items-center lg:gap-0!">
      <Stage label={locale === "de" ? "Zwei Teams beim Tauziehen" : "Two teams at a tug of war"} className="h-[clamp(150px,30dvh,280px)] w-full max-w-2xl" />
      <div role="status" className="mt-6">
        <h2 className="font-display text-2xl font-bold leading-tight lg:text-4xl">{t("speedduel.searching")}</h2>
        <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted-foreground">{t("speedduel.searchingHint")}</p>
      </div>
      <div className="mx-auto mt-5 h-2.5 w-64 overflow-hidden rounded-full bg-muted motion-reduce:hidden" aria-hidden><div className="h-full w-full origin-left rounded-full bg-primary" style={{ animation: "dock-fill 8s linear forwards" }} /></div>
      <Button variant="outline" size="lg" className="mx-auto mt-6" onClick={onCancel}>{t("speedduel.cancel")}</Button>
    </div>
  );
}

/** An open room: code, picture and link lead to the same place. */
export function Room({ code, onCancel }: { code: string; onCancel: () => void }) {
  const { t, locale } = useT();
  const de = locale === "de";
  const [copied, setCopied] = useState(false);
  const link = `${window.location.origin}/play/speed-duel?room=${code}`;
  const picture = useMemo(() => qrCode(link), [link]);
  const mobile = "share" in navigator && window.matchMedia("(pointer: coarse)").matches;
  return (
    <div className="play-stage sm:max-lg:landscape:grid! sm:max-lg:landscape:max-w-[52rem]! sm:max-lg:landscape:grid-cols-2 sm:max-lg:landscape:items-center sm:max-lg:landscape:gap-6">
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 lg:gap-5">
        <h2 className="font-display text-2xl font-bold leading-tight lg:hidden">{t("speedduel.hostTitle")}</h2>
        {picture && (
          <div className="rounded-3xl bg-white p-4 shadow-[0_10px_30px_-14px_oklch(0.2_0.02_255/.45)] lg:p-6">
            <svg viewBox={`0 0 ${picture.length} ${picture.length}`} role="img" aria-label={de ? "QR-Code mit dem Link zu diesem Raum" : "QR code with the link to this room"} shapeRendering="crispEdges" className="size-[min(13rem,31dvh)] sm:max-lg:portrait:size-80 sm:max-lg:landscape:size-[38dvh] lg:size-72"><path d={qrPath(picture)} fill="#0b1220" /></svg>
          </div>
        )}
        <p className="select-all font-mono text-4xl font-bold leading-none tracking-[0.2em] lg:text-6xl" aria-label={`${t("speedduel.roomCode")}: ${[...code].join(" ")}`}>{code}</p>
      </div>
      <div className="flex flex-col gap-3 pt-3 text-center lg:gap-5 lg:pt-0 lg:text-left">
        <h2 aria-hidden className="hidden font-display text-5xl font-bold leading-tight lg:block">{t("speedduel.hostTitle")}</h2>
        <p className="text-[15px] leading-snug text-muted-foreground lg:text-lg lg:leading-relaxed">{de ? "Lass den Code scannen, schick den Link oder sag ihn an. Das Duell beginnt, sobald jemand beitritt. Lass diese Seite offen." : "Let your friend scan the code, send the link or read it out. The duel starts as soon as somebody joins. Keep this page open."}</p>
        <Button size="lg" className="w-full rounded-2xl" onClick={async () => setCopied((await shareText(`${t("speedduel.shareText", { code })}\n${link}`)) === "copied")}>
          {copied ? <Check className="h-5 w-5" aria-hidden /> : mobile ? <Share2 className="h-5 w-5" aria-hidden /> : <Copy className="h-5 w-5" aria-hidden />}{t(copied ? "speedduel.copied" : "speedduel.shareLink")}
        </Button>
        <div className="flex items-center justify-between gap-3">
          <p role="status" className="flex items-center gap-2 text-[15px] font-medium"><Loader2 className="h-5 w-5 animate-spin text-primary motion-reduce:animate-none" aria-hidden />{t("speedduel.waiting")}</p>
          <Button variant="ghost" onClick={onCancel}>{t("speedduel.cancel")}</Button>
        </div>
      </div>
    </div>
  );
}
