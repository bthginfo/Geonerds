import { FlagImage } from "@/components/flag-image";

/** Flag and name of the country a question is about, as large as the .play-picture allows. */
export function CountrySign({ name, flag }: { name: string; flag: string }) {
  return (
    <div className="flex flex-col items-center gap-[clamp(8px,6cqh,24px)] text-center">
      <FlagImage code={flag} alt="" className="rounded-xl shadow-[0_14px_34px_-14px_oklch(0.2_0.03_255/.55)] transition-[width] duration-200" style={{ width: "min(76cqw, 88cqh, 26rem)" }} />
      <p className="text-balance font-display font-bold leading-none" style={{ fontSize: "clamp(1.6rem, min(15cqh, 11cqw), 3.6rem)" }}>{name}</p>
    </div>
  );
}
