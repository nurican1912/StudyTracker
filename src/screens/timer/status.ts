import type { Snapshot } from "../../lib/engine";
import type { Locale } from "../../lib/i18n";
import { formatTimeOfDay } from "../../lib/time";

export function statusText(
  s: Snapshot,
  t: (k: string, v?: Record<string, string>) => string,
  locale: Locale,
): string {
  const { kind, running, counting, elapsedMs, sessionStartedMs } = s.timer;
  if (running && kind === "focus") {
    const app = s.foreground?.displayName ?? "";
    if (s.away) return t("status.away");
    if (counting) return t("status.counting", { app });
    return s.foreground ? t("status.notCounted", { app }) : t("status.waiting");
  }
  if (running) return t("status.started", { time: formatTimeOfDay(sessionStartedMs ?? s.nowMs, locale) });
  // A focus' elapsed is today's total, so only a session says it was paused.
  const paused = kind === "focus" ? sessionStartedMs != null : elapsedMs > 0;
  return t(paused ? "status.paused" : "status.ready");
}
