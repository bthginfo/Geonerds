"use client";

import { useId } from "react";
import { FlagImage } from "@/components/flag-image";
import { cn } from "@/lib/utils";
import { heapColours } from "./powders";

/** Height of the heap for two, one and no handful left. */
const HEIGHTS = [0.06, 0.5, 1];

/** A brass bowl with a heap of powder, and the flag of its country stuck into it. */
export function PowderBowl({ powder, flag, handfuls, className }: { powder: number; flag: string; handfuls: number; className?: string }) {
  const id = useId(), { light, main, dark } = heapColours(powder), height = HEIGHTS[Math.max(0, Math.min(2, handfuls))];
  return (
    <span className={cn("relative block", className)} aria-hidden>
      <svg viewBox="0 6 104 100" className="block h-full w-full overflow-visible">
        <defs>
          <linearGradient id={`${id}p`} x2="1" y2=".5"><stop offset="0" stopColor={light} /><stop offset=".35" stopColor={main} /><stop offset="1" stopColor={dark} /></linearGradient>
          <linearGradient id={`${id}b`} x2="0" y2="1"><stop offset="0" stopColor="#ffe6a0" /><stop offset=".35" stopColor="#e2a32e" /><stop offset="1" stopColor="#8a5410" /></linearGradient>
        </defs>
        <ellipse cx="52" cy="103" rx="38" ry="4" fill="#12062f" opacity=".35" />
        <g style={{ transform: `scaleY(${height})`, transformOrigin: "52px 78px" }} className="transition-transform duration-300 ease-out motion-reduce:transition-none">
          <path fill={`url(#${id}p)`} d="M52 34 44.200 37.900 39.900 42.800 35.100 48.100 30.400 53.700 25.400 59.500 20.200 65.500 16.400 71.700 10 79H94L89.400 71.400 84.400 65 79.900 58.800 75.400 52.900 69.900 47.300 65.500 42.100 60.300 37.500Z" />
          <path stroke={light} strokeWidth="1.600" strokeLinecap="round" d="M51.700 55.400h1.600M50.200 75.100h1.600M58.300 50.100h1.600M34.900 56.600h1.600M31.100 67.500h1.600M53.300 52.200h1.600M75.800 70.600h1.600M51.900 63.800h1.600M21.100 74.300h1.600M54.600 64.800h1.600M44.800 67.600h1.600M49.300 40.800h1.600" />
          <path stroke={dark} strokeWidth="1.600" strokeLinecap="round" d="M61.500 59.200h1.400M73.600 66.500h1.400M60.400 52.800h1.400M45.900 59.200h1.400M53.500 57.700h1.400M46.800 69h1.400M53.700 42.700h1.400M60.200 45.800h1.400M42.800 52.900h1.400M66.700 57.600h1.400M38.600 75.200h1.400M59.100 57h1.400" />
        </g>
        <path fill={`url(#${id}b)`} d="M5 76h94c-2 18-16 28-47 28S7 94 5 76Z" />
        <path fill="#fff1c0" fillOpacity=".75" d="M5 75h94v3.200H5Z" />
        <path fill="none" stroke="#7a4a0c" strokeOpacity=".45" strokeWidth="1.400" d="M13 86h78M20 93h64" />
      </svg>
      <span className="absolute left-[31%] top-0 h-[66%] transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `translateY(${(1 - height) * 34}%) rotate(-4deg)`, transformOrigin: "0 100%" }}>
        <span className="absolute inset-y-0 left-0 w-[3px] rounded-full bg-[#f6e3bb] shadow-[1px_0_0_#a87a2e]" />
        <FlagImage code={flag} rounded={false} className="absolute left-[3px] top-0.5 h-auto w-[clamp(34px,5.4vh,46px)] rounded-r-[3px] lg:landscape:w-[56px] shadow-[0_2px_5px_rgba(18,6,47,.45)] ring-black/25" />
      </span>
    </span>
  );
}
