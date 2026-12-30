"use client";

import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Lantern } from "./lantern";
import styles from "./scene.module.css";

/** What the line under the map has to say. Always the same height, whatever it is. */
export type Info =
  | { kind: "goal"; title: string; note: string }
  | { kind: "plan"; title: string; note: string; warning?: string; hint?: string }
  | { kind: "fact"; title: string; note: string; late: boolean }
  | { kind: "ask"; title: string; button: string; ready: boolean; onAsk: () => void }
  | { kind: "note"; note: string };

export function InfoLine({ info }: { info: Info }) {
  return (
    <div className={styles.info}>
      {info.kind === "ask" ? (
        <div className={styles.ask}>
          <p className={cn(styles.question, "min-w-0 font-display font-bold leading-[1.1]")}>{info.title}</p>
          <Button variant="secondary" disabled={!info.ready} onClick={info.onAsk} className="min-h-11 shrink-0 px-3 text-sm"><Clock className="h-4 w-4 shrink-0" aria-hidden />{info.button}</Button>
        </div>
      ) : info.kind === "fact" ? (
        <p className={styles.fact}><strong className={cn("font-display font-bold", info.late ? "text-danger" : "text-[#ffd564]")}>{info.title}</strong>{" "}<span>{info.note}</span></p>
      ) : info.kind === "note" ? (
        <p className={cn(styles.note, "max-w-xl font-semibold leading-snug text-[#ffd564]")}><svg viewBox="0 0 24 30" className="-my-2 mr-1.5 inline-block h-[1.5em] w-[1.2em] -translate-y-[0.1em] align-middle" aria-hidden><Lantern lit={false} /></svg>{info.note}</p>
      ) : (
        <div className="min-w-0">
          <p className={cn(info.kind === "goal" ? styles.goal : styles.question, "truncate font-display font-bold leading-tight")} style={{ "--letters": info.title.length } as React.CSSProperties}>{info.title}</p>
          <p className={cn(styles.hint, "mt-0.5 leading-tight text-muted-foreground")}>
            {info.note}
            {info.kind === "plan" && info.warning && <>{" "}<span className="ml-0.5 whitespace-nowrap font-bold text-danger"><Clock className="mr-1 inline h-[1.05em] w-[1.05em] align-[-0.15em]" strokeWidth={2.8} aria-hidden />{info.warning}</span></>}
            {info.kind === "plan" && info.hint && <>{" "}<span className="ml-0.5 whitespace-nowrap font-semibold text-[#ffd564]">{info.hint}</span></>}
          </p>
        </div>
      )}
    </div>
  );
}
