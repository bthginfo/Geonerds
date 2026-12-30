"use client";

import { useEffect, useRef, useState } from "react";
import { Globe2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";

export interface GlobeSceneHandle {
  /** Resolves when the first complete frame can be shown. */
  ready: Promise<void>;
  dispose: () => void;
}

const COPY = {
  en: {
    loading: "Loading the globe…",
    title: "The 3D globe can’t run here",
    body: "This game needs WebGL. It may be switched off in your browser, or your device ran out of graphics memory. Close other tabs or turn on hardware acceleration, then try again.",
    network: "The globe images didn’t load. Check your connection and try again.",
    lost: "Your device paused the graphics. The globe comes back on its own in a moment. If it doesn’t, reload it.",
    retry: "Try again",
    exit: "Back to the game page",
    credit: "Earth: NASA Blue Marble, Natural Earth",
  },
  de: {
    loading: "Globus wird geladen…",
    title: "Der 3D-Globus läuft hier nicht",
    body: "Dieses Spiel braucht WebGL. Vielleicht ist es im Browser ausgeschaltet oder der Grafikspeicher deines Geräts ist voll. Schließ andere Tabs oder schalte die Hardwarebeschleunigung ein und versuch es noch einmal.",
    network: "Die Bilder des Globus wurden nicht geladen. Prüfe deine Verbindung und versuch es noch einmal.",
    lost: "Dein Gerät hat die Grafik angehalten. Der Globus kommt gleich von selbst zurück. Falls nicht, lade ihn neu.",
    retry: "Noch einmal versuchen",
    exit: "Zurück zur Spielseite",
    credit: "Erde: NASA Blue Marble, Natural Earth",
  },
};

/**
 * Mounts a WebGL scene into a full-size container and covers everything that can go
 * wrong around it: no WebGL, failed downloads, lost graphics context, unmounting.
 * `create` runs once per mount (and again after a retry).
 */
export function GlobeHost({
  create,
  onReady,
  onExit,
  label,
  className,
  background = "#04060e",
}: {
  create: (container: HTMLDivElement, events: { onContextLost: () => void; onContextRestored: () => void }) => GlobeSceneHandle;
  onReady?: () => void;
  onExit: () => void;
  /** Accessible name of the 3D view. */
  label: string;
  className?: string;
  /** Colour of the sky around the globe. */
  background?: string;
}) {
  const { locale } = useT();
  const copy = COPY[locale];
  const container = useRef<HTMLDivElement>(null);
  const createRef = useRef(create);
  const readyRef = useRef(onReady);
  useEffect(() => { createRef.current = create; readyRef.current = onReady; });
  const [status, setStatus] = useState<"loading" | "ready" | "webgl" | "network" | "lost">("loading");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let alive = true;
    let scene: GlobeSceneHandle | null = null;
    setStatus("loading");
    try {
      scene = createRef.current(element, {
        onContextLost: () => { if (alive) setStatus("lost"); },
        onContextRestored: () => { if (alive) setStatus("ready"); },
      });
    } catch (error) {
      console.warn("Globe unavailable:", error);
      setStatus("webgl");
      return;
    }
    scene.ready.then(
      () => { if (alive) { setStatus((current) => (current === "loading" ? "ready" : current)); readyRef.current?.(); } },
      () => { if (alive) setStatus("network"); },
    );
    return () => { alive = false; scene?.dispose(); };
  }, [attempt]);

  const failed = status === "webgl" || status === "network" || status === "lost";
  return (
    <div className={className}>
      <div ref={container} role="img" aria-label={label} className="absolute inset-0 overflow-hidden" style={{ backgroundColor: background }} />
      {status === "loading" && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center" style={{ backgroundColor: background }} role="status">
          <p className="flex flex-col items-center gap-3 text-sm text-slate-300">
            <Globe2 className="h-9 w-9 animate-pulse text-sky-300 motion-reduce:animate-none" aria-hidden />
            {copy.loading}
          </p>
        </div>
      )}
      {failed && (
        <div className="absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-[#04060e]/90 p-4" role="alert">
          <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-5 text-center text-foreground">
            <Globe2 className="mx-auto h-9 w-9 text-primary" aria-hidden />
            <h2 className="mt-3 text-lg font-bold">{copy.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{status === "network" ? copy.network : status === "lost" ? copy.lost : copy.body}</p>
            <div className="mt-4 grid gap-2">
              <Button className="gap-2" onClick={() => setAttempt((n) => n + 1)}><RefreshCw className="h-4 w-4" aria-hidden />{copy.retry}</Button>
              <Button variant="outline" onClick={onExit}>{copy.exit}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function GlobeCredit({ className }: { className?: string }) {
  const { locale } = useT();
  return <p className={className}>{COPY[locale].credit}</p>;
}
