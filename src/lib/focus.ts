import { useCallback, useState } from "react";
import { engine, type Focus, type TimerView } from "./engine";
import { usePolled } from "./usePolled";

const HOUR_MS = 3_600_000;

/** A preset category or focus shows its translated name until the user renames it. */
export function presetName(x: { preset: string | null; name: string | null }, t: (key: string) => string): string {
  return x.name ?? t("category." + x.preset);
}

/** With a goal the ring fills toward it; without one it laps every hour. */
export function timerRing(timer: TimerView): { progress: number; goalTick: boolean } {
  const goal = timer.focus?.goalMs ?? null;
  if (goal) return { progress: Math.min(timer.elapsedMs / goal, 1), goalTick: true };
  return { progress: (timer.elapsedMs % HOUR_MS) / HOUR_MS, goalTick: false };
}

/** The focus list with today's times. Re-queried when `deps` change, on `reload`, and by the 10 s refresh. */
export function useFocuses(deps: unknown[]): { focuses: Focus[] | null; reload: () => void } {
  const [count, setCount] = useState(0);
  const focuses = usePolled(() => engine.listFocuses(), [...deps, count]);
  const reload = useCallback(() => setCount((n) => n + 1), []);
  return { focuses, reload };
}
