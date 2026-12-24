"use client";

import { ChevronDown } from "lucide-react";
import { PERMANENT_GAMES } from "@/games/registry";
import { useT } from "@/i18n/I18nProvider";

/** Short, factual answers for visitors and for assistants that quote the page. */
export function HomeFaq() {
  const { locale } = useT();
  const items = locale === "de" ? [
    ["Was ist GeoNerds?", `GeoNerds ist eine kostenlose Seite mit ${PERMANENT_GAMES.length} Geografie-Spielen: Flaggen, Karten, Hauptstädte, Städte, Grenzen, Wort- und Logikrätsel. Du spielst direkt im Browser, auf dem Handy oder am Computer.`],
    ["Kostet es etwas oder brauche ich ein Konto?", "Nein. Alle Spiele sind kostenlos und ohne Werbung, ein Konto ist nicht nötig. Mit einem Konto erscheinen deine Ergebnisse in der Online-Rangliste und du kannst andere Spieler zum Duell fordern."],
    ["Welche Spiele gibt es jeden Tag neu?", "Länder-Golf, Ballonreise, 5 Pins, Geo-Gruppen, Buchstaben-Atlas, Ortsspuren, Geo-Klammern, Seltene Funde, Größer als gedacht und das Flaggen-Rubbellos. Um Mitternacht (UTC) gibt es neue Aufgaben, und alle Spieler bekommen dieselben."],
    ["Womit fange ich am besten an?", "Mit dem Flaggen-Quiz oder „Auf der Karte finden“ auf der Stufe Leicht. Im Übungsmodus gibt es keine Punkte und keine Leben, dafür zu jeder Antwort die Lösung."],
    ["Eignet sich GeoNerds für Schule und Unterricht?", "Ja. Die Spiele laufen ohne Installation und ohne Anmeldung, die meisten haben mehrere Schwierigkeitsstufen, und nach jeder Antwort siehst du die Lösung."],
  ] : [
    ["What is GeoNerds?", `GeoNerds is a free website with ${PERMANENT_GAMES.length} geography games: flags, maps, capitals, cities, borders, word puzzles and logic. You play in the browser, on your phone or computer.`],
    ["Is it free, and do I need an account?", "Every game is free and has no ads, and you don't need an account. With one, your results appear on the online leaderboard and you can challenge other players to a duel."],
    ["Which games are new every day?", "Country Golf, Balloon Voyage, Five Pins, Geo Groups, Letter Atlas, Place Trails, Geo Brackets, Rare Finds, Bigger Than You Think and Flag Scratch. New boards arrive at midnight UTC and are the same for every player."],
    ["Where should I start?", "Try Flag Quiz or Find on Map on Easy. Practice mode has no points and no lives, and shows the solution to every question."],
    ["Can I use GeoNerds in class?", "Yes. The games need no installation or sign-up, most have several difficulty levels, and the solution is shown after each answer."],
  ];
  return (
    <section aria-labelledby="faq-title" className="min-w-0">
      <h2 id="faq-title" className="mb-3.5 font-display text-2xl font-bold leading-tight">{locale === "de" ? "Häufige Fragen" : "Common questions"}</h2>
      <div className="overflow-hidden rounded-3xl bg-card ring-1 ring-inset ring-border/60">
        {items.map(([question, answer]) => (
          <details key={question} className="geo-game-row group">
            <summary className="flex min-h-15 cursor-pointer list-none items-center gap-3 px-4 py-3 text-[15px] font-semibold sm:px-5 focus-visible:outline-offset-[-3px]"><h3 className="flex-1">{question}</h3><ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden /></summary>
            <p className="max-w-[70ch] px-4 pb-5 text-[15px] leading-relaxed text-muted-foreground sm:px-5">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}
