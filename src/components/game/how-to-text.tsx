import { cn } from "@/lib/utils";

/** First line: what to do. Every further line starts with a short label, such as "Points: …". A percent sign stays with its number. */
export function howToParts(text: string): { lead: string; rules: { label: string; text: string }[] } {
  const [lead = "", ...lines] = text.replace(/(\d) %/g, "$1\u00a0%").split("\n");
  return { lead, rules: lines.map((line) => { const at = line.indexOf(": "); return { label: line.slice(0, at), text: line.slice(at + 2) }; }) };
}

/** How a game works: one plain paragraph, then the rules as a list that is quick to scan. */
export function HowToText({ text, className }: { text: string; className?: string }) {
  const { lead, rules } = howToParts(text);
  return (
    <div className={cn("text-[15px] leading-relaxed", className)}>
      <p>{lead}</p>
      {rules.length > 0 && (
        <dl className="mt-3 divide-y divide-border/60 border-t border-border/60">
          {rules.map((rule) => (
            <div key={rule.label} className="grid grid-cols-[5.4rem_minmax(0,1fr)] gap-x-3 py-2.5">
              <dt className="hyphens-auto break-words font-semibold">{rule.label}</dt>
              <dd className="text-pretty text-muted-foreground">{rule.text}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
