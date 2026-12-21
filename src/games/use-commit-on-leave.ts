"use client";

import { useEffect, useRef } from "react";

/**
 * Hands a finished run over even when the player never presses "Continue":
 * closing the tab, following a link or leaving the app in the background on
 * the wrap-up panel used to drop the score, the collection progress and the
 * finish count. `commit` must be idempotent.
 */
export function useCommitOnLeave(commit: () => void, { active = true, hiddenMs = 0 }: { active?: boolean; /** Also commit after the page stayed hidden this long; 0 = never. */ hiddenMs?: number } = {}) {
  const latest = useRef({ commit, active });
  const generation = useRef(0);
  useEffect(() => { latest.current = { commit, active }; });
  useEffect(() => {
    let timer: number | undefined;
    const run = () => { if (latest.current.active) latest.current.commit(); };
    const onVisibility = () => {
      window.clearTimeout(timer);
      if (hiddenMs > 0 && document.visibilityState === "hidden") timer = window.setTimeout(run, hiddenMs);
    };
    const mounts = generation;
    const own = ++mounts.current;
    window.addEventListener("pagehide", run);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", run);
      document.removeEventListener("visibilitychange", onVisibility);
      // Deferred, so that React's development remount does not count as leaving.
      window.setTimeout(() => { if (mounts.current === own) run(); }, 0);
    };
  }, [hiddenMs]);
}
