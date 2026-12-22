import type { TimerView } from "./engine";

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
