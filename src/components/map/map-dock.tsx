import { cn } from "@/lib/utils";

/** Room an answer bar takes at the lower edge of a map, for `bottomInset`. */
export const MAP_DOCK_PX = 190;

/** An answer bar over the lower edge of a map, so the map itself never changes size. */
export function MapDock({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("absolute inset-x-0 bottom-0 z-20 px-4 sm:inset-x-auto sm:left-4 sm:w-[27rem] sm:max-w-[calc(100%-2rem)] sm:px-0 lg:pb-4", className)}>{children}</div>;
}
