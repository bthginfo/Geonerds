"use client";

import { useT } from "@/i18n/I18nProvider";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { useGameInfo } from "./game-help";

export interface LeaveInfo {
  /** Questions answered so far. */
  done: number;
  /** 0 for a run without a fixed length. */
  total: number;
  /** Ends the run here and keeps its points. */
  onFinish?: () => void;
  practice?: boolean;
  /** A duel has one attempt: leaving forfeits it. */
  challenge?: boolean;
}

/** Leaving used to throw a run away without a word. */
export function LeaveSheet({ open, onStay, onLeave, info }: { open: boolean; onStay: () => void; onLeave: () => void; info: LeaveInfo }) {
  const { locale } = useT();
  const de = locale === "de";
  const game = useGameInfo()?.gameId;
  const keep = info.onFinish && !info.challenge && !info.practice;
  return (
    <Modal {...(game && { game })} open={open} onClose={onStay} title={de ? "Spiel beenden?" : "End this game?"}>
      <p className="text-sm leading-relaxed text-muted-foreground">
        {info.challenge
          ? (de ? "Ein Duell hat nur einen Versuch. Wenn du jetzt gehst, ist er weg." : "A duel has only one attempt. If you leave now, it is gone.")
          : info.practice
            ? info.total ? (de ? `Du hast ${info.done} von ${info.total} geübt.` : `You practised ${info.done} of ${info.total}.`) : (de ? "Übungsrunden werden nicht gewertet." : "Practice rounds do not count.")
            : keep
              ? `${info.total ? (de ? `Du hast ${info.done} von ${info.total} beantwortet. ` : `You answered ${info.done} of ${info.total}. `) : ""}${de ? "Deine Punkte zählen, wenn du hier abschließt." : "Your points count if you finish here."}`
              : (de ? "Diese Runde wird nicht gewertet, wenn du jetzt gehst." : "This round will not count if you leave now.")}
      </p>
      <div className="mt-5 grid gap-2">
        <Button size="lg" data-autofocus onClick={onStay}>{de ? "Weiterspielen" : "Keep playing"}</Button>
        {keep && <Button variant="secondary" size="lg" onClick={() => { onStay(); info.onFinish!(); }}>{de ? "Abschließen und Punkte behalten" : "Finish and keep my points"}</Button>}
        <Button variant="ghost" onClick={() => { onStay(); onLeave(); }}>{info.practice ? (de ? "Übung beenden" : "End practice") : de ? "Ohne Ergebnis verlassen" : "Leave without a result"}</Button>
      </div>
    </Modal>
  );
}
