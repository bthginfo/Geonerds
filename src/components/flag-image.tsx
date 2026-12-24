"use client";

import { cn } from "@/lib/utils";
import ratios from "@/data/flag-ratios.json";

// True width/height aspect ratio per flag (from the real, proportioned SVGs).
const RATIOS = ratios as Record<string, number>;

interface FlagImageProps {
  code: string;
  alt?: string;
  className?: string;
  /** Kept for API compatibility; text is no longer obscured. */
  hideText?: boolean;
  rounded?: boolean;
  style?: React.CSSProperties;
}

/** A flag as large as its .play-picture allows, at its true proportions. */
export function FitFlag({ code, alt = "", max = "27rem" }: { code: string; alt?: string; max?: string }) {
  const ratio = RATIOS[code.trim().toLowerCase()] ?? 1.5;
  return <FlagImage code={code} alt={alt} className="rounded-xl shadow-[0_14px_34px_-14px_oklch(0.2_0.03_255/.55)] transition-[width] duration-200" style={{ width: `min(100cqw, calc((100cqh - 14px) * ${ratio}), ${max})` }} />;
}

export function FlagImage({ code, alt = "", className, rounded = true, style }: FlagImageProps) {
  const normalizedCode = code.trim().toLowerCase();
  const ratio = RATIOS[normalizedCode];
  const src = `/flags-true/${normalizedCode}.svg`;
  return (
    <div
      className={cn(
        "relative flex items-center justify-center overflow-hidden bg-transparent ring-1 ring-black/10",
        rounded && "rounded-lg",
        className
      )}
      // Use the flag's real proportions; this overrides any aspect-[4/3] the
      // caller passed, so every flag is shown at its true shape with no bars.
      style={ratio ? { aspectRatio: String(ratio), ...style } : style}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={alt} draggable={false} className="h-full w-full object-contain" />
    </div>
  );
}
