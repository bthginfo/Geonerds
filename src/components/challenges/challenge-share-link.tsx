"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useT } from "@/i18n/I18nProvider";

export function ChallengeShareLink({ path }: { path: string }) {
  const { locale } = useT();
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(path);
  const [canShare, setCanShare] = useState(false);
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  useEffect(() => {
    setUrl(new URL(path, window.location.origin).href);
    setCanShare(typeof navigator.share === "function");
  }, [path]);

  async function copy() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setCopied(false);
    setFallback(false);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setFallback(true);
      input.current?.focus();
      input.current?.select();
    } finally { lock.current = false; setBusy(false); }
  }

  async function share() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setFallback(false);
    try {
      await navigator.share({ title: "GeoNerds", text: locale === "de" ? "Ich fordere dich zum Geo-Duell heraus. Schaffst du mehr Punkte?" : "I challenge you to a geography duel. Can you beat my score?", url });
    } catch (error) {
      if (!(error instanceof Error && error.name === "AbortError")) {
        setFallback(true);
        input.current?.focus();
        input.current?.select();
      }
    } finally { lock.current = false; setBusy(false); }
  }

  const de = locale === "de";
  return <div className="min-w-0">
    <label htmlFor={id} className="block text-sm font-semibold">{de ? "Einladungslink" : "Invitation link"}</label>
    <input ref={input} id={id} readOnly value={url} onFocus={(event) => event.currentTarget.select()} className="geo-control mt-2 w-full min-w-0 !text-sm" />
    <div className="mt-2 grid auto-cols-fr grid-flow-col gap-2">
      {canShare && <Button type="button" disabled={busy} onClick={() => void share()}><Share2 className="h-4 w-4" aria-hidden />{de ? "Teilen" : "Share"}</Button>}
      <Button type="button" variant={canShare ? "secondary" : "primary"} disabled={busy} onClick={() => void copy()}>{copied ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}{copied ? (de ? "Kopiert" : "Copied") : (de ? "Link kopieren" : "Copy link")}</Button>
    </div>
    <p role="status" className={fallback ? "mt-2 text-sm leading-relaxed text-muted-foreground" : "sr-only"}>{fallback ? (de ? "Das hat dein Browser nicht erlaubt. Der Link ist markiert, kopiere ihn von Hand." : "Your browser did not allow that. The link is selected, copy it by hand.") : copied ? (de ? "Der Link ist in deiner Zwischenablage." : "The link is in your clipboard.") : ""}</p>
  </div>;
}
