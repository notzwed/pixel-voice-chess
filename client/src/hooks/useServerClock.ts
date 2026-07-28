import { useEffect, useState } from "react";
import type { ClockSnapshot } from "@pixel-voice-chess/shared";

interface DisplayClock {
  whiteMs: number | null;
  blackMs: number | null;
}

export function useServerClock(clock: ClockSnapshot | null): DisplayClock {
  const [, refresh] = useState(0);
  useEffect(() => {
    if (!clock?.activeColor || clock.activeSince === null) return;
    const timer = window.setInterval(() => refresh((value) => value + 1), 100);
    return () => window.clearInterval(timer);
  }, [clock?.activeColor, clock?.activeSince]);

  if (!clock) return { whiteMs: null, blackMs: null };
  const serverOffset = clock.serverNow - Date.now();
  const serverNow = Date.now() + serverOffset;
  const elapsed =
    clock.activeSince === null ? 0 : Math.max(0, serverNow - clock.activeSince);
  return {
    whiteMs:
      clock.whiteMs === null
        ? null
        : Math.max(0, clock.whiteMs - (clock.activeColor === "white" ? elapsed : 0)),
    blackMs:
      clock.blackMs === null
        ? null
        : Math.max(0, clock.blackMs - (clock.activeColor === "black" ? elapsed : 0))
  };
}

export function formatClock(ms: number | null): string | null {
  if (ms === null) return null;
  const safe = Math.max(0, ms);
  const minutes = Math.floor(safe / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1_000);
  const tenths = Math.floor((safe % 1_000) / 100);
  return safe < 10_000
    ? `${minutes}:${String(seconds).padStart(2, "0")}.${tenths}`
    : `${minutes}:${String(seconds).padStart(2, "0")}`;
}
