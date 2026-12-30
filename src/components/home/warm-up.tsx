"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from "d3-geo";
import { useReducedMotion } from "framer-motion";
import { Check, Flame, X } from "lucide-react";
import { COUNTRIES, countryName } from "@/data/countries";
import { featuresByCcn3, type CountryFeature } from "@/lib/geo";
import { haptic } from "@/lib/haptics";
import { regionLabel } from "@/lib/regions";
import { sound } from "@/lib/sound";
import type { Country } from "@/lib/types";
import { cn, tweenAt } from "@/lib/utils";
import { useSeason } from "@/hooks/use-season";
import type { Season } from "@/lib/season";
import { useSettings } from "@/store/settings";
import { useT } from "@/i18n/I18nProvider";
import { localizedHref } from "@/i18n/locale-path";
import { Ball } from "./warm-up-frame";
import { dealWarmUp, viewOf, type GlobeView, type WarmUpRound } from "./warm-up-round";

const BEST_KEY = "geonerds-warmup";
const GRATICULE = geoGraticule10();
const START: GlobeView = { lon: -40, lat: 18, zoom: 1 };

/** Colours of the globe, from .home-globe in globals.css or from the look of a festival in season.css. */
const INKS = ["air", "sea-1", "sea-2", "sea-3", "grid", "land", "coast", "lit", "glow", "lit-edge"] as const;
type Inks = Record<(typeof INKS)[number], string>;
function readInks(canvas: HTMLCanvasElement): Inks {
  const style = getComputedStyle(canvas);
  return Object.fromEntries(INKS.map((ink) => [ink, style.getPropertyValue(`--${ink}`).trim()])) as Inks;
}

interface Scene { view: GlobeView; lit?: CountryFeature; litAlpha: number; name?: string }
interface Dress {
  inks: Inks;
  look: Season | null;
  /** Holi: countries named correctly keep the powder they got. */
  powder: ReadonlyMap<CountryFeature, string>;
}

/** Ribs of the Halloween pumpkin: they run from stem to base and turn with the globe. */
function drawRibs(ctx: CanvasRenderingContext2D, center: number, radius: number, lon: number, px: number) {
  ctx.save();
  ctx.beginPath(); ctx.arc(center, center, radius, 0, 7); ctx.clip();
  const first = -90 - ((lon % 30) + 30) % 30;
  for (const [shift, color, width] of [[15, "rgba(255,214,150,.2)", 20], [0, "rgba(96,26,0,.34)", 6]] as const) {
    ctx.beginPath();
    for (let angle = first + shift; angle < 90; angle += 30) {
      const side = Math.sin((angle * Math.PI) / 180);
      if (angle > -90) { ctx.moveTo(center, center - radius); ctx.ellipse(center, center, radius * Math.abs(side), radius, 0, -Math.PI / 2, Math.PI / 2, side < 0); }
    }
    ctx.strokeStyle = color; ctx.lineWidth = width * px; ctx.stroke();
  }
  ctx.restore();
}
const POWDERS = ["#ff2e8a", "#ffb400", "#17b978", "#7a3cff", "#ff5a1f", "#12a5e8"];

function paint(canvas: HTMLCanvasElement, features: readonly CountryFeature[], scene: Scene, { inks, look, powder }: Dress) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const size = canvas.width, center = size / 2, radius = size * 0.462, { lon, lat, zoom } = scene.view;
  // On the first of April south is up.
  const projection = geoOrthographic().rotate([-lon, -lat, look === "april" ? 180 : 0]).translate([center, center]).scale(radius * zoom)
    .clipAngle(zoom <= 1 ? 90 : (Math.asin(1 / zoom) * 180) / Math.PI).precision(0.4);
  const path = geoPath(projection, ctx), px = size / 340;
  ctx.clearRect(0, 0, size, size);
  const air = ctx.createRadialGradient(center, center, radius * 0.96, center, center, radius * 1.08);
  air.addColorStop(0, `rgb(${inks.air} / .55)`); air.addColorStop(1, `rgb(${inks.air} / 0)`);
  ctx.fillStyle = air; ctx.fillRect(0, 0, size, size);
  const sea = ctx.createRadialGradient(center - radius * 0.35, center - radius * 0.45, radius * 0.1, center, center, radius);
  sea.addColorStop(0, inks["sea-1"]); sea.addColorStop(0.55, inks["sea-2"]); sea.addColorStop(1, inks["sea-3"]);
  ctx.beginPath(); ctx.arc(center, center, radius, 0, 7); ctx.fillStyle = sea; ctx.fill();
  ctx.beginPath(); path(GRATICULE); ctx.strokeStyle = inks.grid; ctx.lineWidth = px; ctx.stroke();
  ctx.beginPath();
  for (const feature of features) if (feature !== scene.lit) path(feature as unknown as GeoJSON.Feature);
  ctx.fillStyle = inks.land; ctx.fill();
  ctx.strokeStyle = inks.coast; ctx.lineWidth = 1.1 * px; ctx.lineJoin = "round"; ctx.stroke();
  if (look === "halloween") drawRibs(ctx, center, radius, lon, px);
  for (const [feature, color] of powder) if (feature !== scene.lit) { ctx.beginPath(); path(feature as unknown as GeoJSON.Feature); ctx.fillStyle = color; ctx.fill(); ctx.stroke(); }
  if (scene.lit) {
    ctx.beginPath(); path(scene.lit as unknown as GeoJSON.Feature);
    ctx.fillStyle = inks.land; ctx.fill();
    ctx.globalAlpha = scene.litAlpha;
    ctx.save(); ctx.shadowColor = inks.glow; ctx.shadowBlur = 26 * px; ctx.fillStyle = inks.lit; ctx.fill(); ctx.fill(); ctx.restore();
    ctx.strokeStyle = inks["lit-edge"]; ctx.lineWidth = 1.2 * px; ctx.stroke();
    ctx.globalAlpha = 1;
  }
  // Light from the upper left, shade on the far side.
  const shade = ctx.createRadialGradient(center - radius * 0.3, center - radius * 0.4, radius * 0.35, center, center, radius);
  shade.addColorStop(0, "rgba(255,255,255,.10)"); shade.addColorStop(0.5, "rgba(4,10,40,0)"); shade.addColorStop(1, "rgba(4,10,40,.52)");
  ctx.beginPath(); ctx.arc(center, center, radius, 0, 7); ctx.fillStyle = shade; ctx.fill();
  if (scene.name) {
    ctx.font = `700 ${19 * px}px ${getComputedStyle(canvas).fontFamily}`;
    ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
    const y = center + radius * 0.6;
    ctx.lineWidth = 5 * px; ctx.strokeStyle = "rgba(6,16,58,.85)"; ctx.strokeText(scene.name, center, y, radius * 1.7);
    ctx.fillStyle = "#fff"; ctx.fillText(scene.name, center, y, radius * 1.7);
  }
}

/** The hero of the home page: a globe that lights up a country, and four names to choose from. Nothing is scored. */
export function WarmUp() {
  const { locale } = useT();
  const de = locale === "de";
  const pathname = usePathname();
  const reduced = useReducedMotion();
  const canvas = useRef<HTMLCanvasElement>(null);
  const shapes = useRef<Map<string, CountryFeature> | null>(null);
  const scene = useRef<Scene>({ view: START, litAlpha: 0 });
  const frame = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const recent = useRef<string[]>([]);
  const season = useSeason(), festive = useSettings((state) => state.festive), look = festive ? season : null;
  const dress = useRef<Dress | null>(null);
  const [round, setRound] = useState<WarmUpRound | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [count, setCount] = useState(0);
  const [failed, setFailed] = useState(false);
  const good = picked !== null && picked === round?.answer.cca3;

  const draw = useCallback(() => {
    if (canvas.current && shapes.current && dress.current) paint(canvas.current, [...shapes.current.values()], scene.current, dress.current);
  }, []);

  // One frame later, when <html> names the new look too.
  useEffect(() => {
    const id = requestAnimationFrame(() => { if (canvas.current) { dress.current = { inks: readInks(canvas.current), look, powder: new Map() }; draw(); } });
    return () => cancelAnimationFrame(id);
  }, [draw, look]);

  /** Lifts off, turns and comes down over the next country. */
  const flyTo = useCallback((answer: Country) => {
    const lit = shapes.current?.get(String(answer.ccn3));
    if (!lit) return;
    cancelAnimationFrame(frame.current);
    const from = { ...scene.current.view }, to = viewOf(lit.geometry), before = scene.current.lit;
    const turn = geoInterpolate([from.lon, from.lat], [to.lon, to.lat]);
    const length = reduced ? 0 : 1050, start = performance.now();
    const lift = 0.45 * Math.min(1, geoDistance([from.lon, from.lat], [to.lon, to.lat]) / 0.8);
    const step = (now: number) => {
      const t = length ? tweenAt(now, start, length) : 1, ease = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
      const [lon, lat] = t === 1 ? [to.lon, to.lat] : turn(ease);
      const zoom = Math.max(1, Math.exp(Math.log(from.zoom) + (Math.log(to.zoom) - Math.log(from.zoom)) * ease) * (1 - lift * Math.sin(Math.PI * ease)));
      scene.current = t < 0.35 && before ? { view: { lon, lat, zoom }, lit: before, litAlpha: 1 - t / 0.35 } : { view: { lon, lat, zoom }, lit, litAlpha: Math.min(1, Math.max(0, (t - 0.35) / 0.5)) };
      draw();
      if (t < 1) frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  }, [draw, reduced]);

  const next = useCallback((serie: number) => {
    clearTimeout(timer.current);
    if (!shapes.current) return;
    const pool = COUNTRIES.filter((country) => shapes.current!.has(String(country.ccn3)));
    const deal = dealWarmUp(pool, serie, recent.current);
    recent.current = [...recent.current, deal.answer.cca3].slice(-14);
    setRound(deal); setPicked(null);
    flyTo(deal.answer);
  }, [flyTo]);

  useEffect(() => {
    let live = true;
    try { setBest(Math.max(0, Number(localStorage.getItem(BEST_KEY)) || 0)); } catch { /* private mode */ }
    featuresByCcn3("110m").then((map) => { if (live) { shapes.current = map; next(0); } }).catch(() => { if (live) setFailed(true); });
    return () => { live = false; cancelAnimationFrame(frame.current); clearTimeout(timer.current); };
  }, [next]);

  // Sharp at every size and pixel density.
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const size = Math.round(element.clientWidth * Math.min(2, devicePixelRatio || 1));
      // A fresh canvas is 300 wide but only 150 high, so the width alone does not tell.
      if (!size || (size === element.width && size === element.height)) return;
      element.width = element.height = size;
      draw();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [draw]);

  function answer(country: Country) {
    if (!round) return;
    if (picked !== null) { next(streak); return; }
    const right = country.cca3 === round.answer.cca3, serie = right ? streak + 1 : 0;
    setPicked(country.cca3); setStreak(serie); setCount(count + 1);
    if (right) { haptic.success(); sound.correct(); } else { haptic.error(); sound.wrong(); }
    if (serie > best) { setBest(serie); try { localStorage.setItem(BEST_KEY, String(serie)); } catch { /* private mode */ } }
    cancelAnimationFrame(frame.current);
    const lit = shapes.current?.get(String(round.answer.ccn3));
    if (lit && right && look === "holi" && dress.current) dress.current.powder = new Map(dress.current.powder).set(lit, POWDERS[dress.current.powder.size % POWDERS.length]);
    if (lit) { scene.current = { view: viewOf(lit.geometry), lit, litAlpha: 1, name: countryName(round.answer, locale) }; draw(); }
    timer.current = setTimeout(() => next(serie), right ? 1150 : 2300);
  }

  // Drag sideways to turn the globe; dragging up or down still scrolls the page.
  const drag = useRef<{ x: number; y: number } | null>(null);
  function onPointerMove(event: React.PointerEvent) {
    if (!drag.current || !canvas.current) return;
    const { view } = scene.current, per = (look === "april" ? -57.3 : 57.3) / (canvas.current.clientWidth * 0.462 * view.zoom);
    scene.current = { ...scene.current, view: { ...view, lon: view.lon - (event.clientX - drag.current.x) * per, lat: Math.max(-80, Math.min(80, view.lat + (event.clientY - drag.current.y) * per)) } };
    drag.current = { x: event.clientX, y: event.clientY };
    draw();
  }

  const name = round ? countryName(round.answer, locale) : "";
  return (
    <>
      <div className="home-globe relative mx-auto aspect-square w-full max-w-[min(100%,24rem)]" data-mood={picked === null ? undefined : good ? "good" : "bad"}>
        <Ball />
        <canvas
          ref={canvas} role="img"
          aria-label={round ? (de ? `Globus. Ein Land in ${regionLabel(round.answer.region, locale)} leuchtet.` : `Globe. A country in ${regionLabel(round.answer.region, locale)} is lit up.`) : (de ? "Globus" : "Globe")}
          className="relative h-full w-full cursor-grab touch-pan-y font-display active:cursor-grabbing"
          onPointerDown={(event) => { drag.current = { x: event.clientX, y: event.clientY }; event.currentTarget.setPointerCapture(event.pointerId); }}
          onPointerMove={onPointerMove}
          onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        />
      </div>
      <div className="home-quiz min-w-0">
        <div className="mb-2.5 flex min-h-8 items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold leading-tight">{de ? "Welches Land leuchtet?" : "Which country is lit?"}</h2>
          {(streak > 0 || best > 0) && (
            <p className="flex shrink-0 items-center gap-1 text-sm font-semibold tabular-nums text-white/85">
              <Flame className={cn("h-4 w-4", streak > 0 ? "fill-[#ffcf3f] text-[#ffcf3f]" : "text-white/60")} aria-hidden />
              <span className="sr-only">{de ? "Serie " : "Streak "}</span>{streak}
            </p>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          {(round?.options ?? [null, null, null, null]).map((country, index) => {
            if (!country) return <span key={index} aria-hidden className="min-h-12 rounded-2xl bg-white/15" />;
            const right = picked !== null && country.cca3 === round!.answer.cca3, wrong = picked === country.cca3 && !right;
            return (
              <button
                key={index} type="button" onClick={() => answer(country)}
                className={cn("flex min-h-12 min-w-0 items-center justify-between gap-2 rounded-2xl px-3.5 py-2 text-left text-[15px] font-semibold leading-tight shadow-sm transition-[background-color,color,transform] duration-150 active:scale-[.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transform-none",
                  picked === null ? "bg-white text-slate-900 hover:bg-[#fff4cf]" : right ? "bg-[#15803d] text-white" : wrong ? "bg-[#c62828] text-white" : "bg-white/25 text-white/85")}
              >
                <span className="min-w-0 hyphens-auto [overflow-wrap:anywhere]">{countryName(country, locale)}</span>
                {right && <Check className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden />}{wrong && <X className="h-5 w-5 shrink-0" strokeWidth={3} aria-hidden />}
              </button>
            );
          })}
        </div>
        <p className="mt-2.5 min-h-5 text-sm leading-snug text-white/85" aria-live="polite">
          {failed ? (de ? "Der Globus lädt gerade nicht. Die Spiele funktionieren trotzdem." : "The globe can't load right now. The games still work.")
            : picked !== null ? (good ? (de ? `Richtig: ${name}.` : `Right: ${name}.`) : (de ? `Richtig wäre: ${name}.` : `The answer: ${name}.`))
              : count >= 3 ? <Link href={localizedHref("/play/outline", pathname)} className="font-semibold text-white underline decoration-white/50 underline-offset-4 hover:decoration-white">{de ? "Mehr davon: Umrisse erraten" : "More like this: guess the outline"}</Link>
                : best > 1 ? (de ? `Dein Rekord: ${best} in Folge.` : `Your best: ${best} in a row.`)
                  : (de ? "Zum Aufwärmen, ohne Punkte." : "Just a warm-up, no points.")}
        </p>
      </div>
    </>
  );
}
