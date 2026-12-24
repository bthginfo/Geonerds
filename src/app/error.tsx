"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";

const RELOAD_KEY = "geonerds-chunk-reload";

/** A tab left open across a release asks for files that no longer exist; one reload fixes that. */
export function isStaleChunkError(error: { name?: string; message?: string }): boolean {
  return error.name === "ChunkLoadError" || /loading (css )?chunk|failed to load chunk|dynamically imported module/i.test(error.message ?? "");
}

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { locale } = useT();
  const de = locale === "de";
  useEffect(() => {
    if (!isStaleChunkError(error)) return;
    try {
      const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
      if (Date.now() - last < 60_000) return;
      sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
      window.location.reload();
    } catch { /* The buttons below still work. */ }
  }, [error]);
  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-20 text-center">
      <h1 className="font-display text-3xl font-bold leading-tight">{de ? "Da ist etwas schiefgelaufen" : "Something went wrong"}</h1>
      <p className="max-w-sm text-[15px] leading-relaxed text-muted-foreground">{de ? "Dein gespeicherter Fortschritt ist nicht betroffen. Lade die Seite neu oder versuche es noch einmal." : "Your saved progress is safe. Reload the page or try again."}</p>
      <div className="mt-2 flex flex-wrap justify-center gap-2">
        <Button onClick={() => window.location.reload()}>{de ? "Neu laden" : "Reload"}</Button>
        <Button variant="secondary" onClick={reset}>{de ? "Noch einmal versuchen" : "Try again"}</Button>
      </div>
    </div>
  );
}
