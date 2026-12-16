import type { Snapshot } from "../../lib/engine";
import type { Locale } from "../../lib/i18n";
import { formatTimeOfDay } from "../../lib/time";

export function statusText(
  s: Snapshot,
  t: (k: string, v?: Record<string, string>) => string,
  locale: Locale,
): string {
  const { running, elapsedMs, sessionStartedMs } = s.timer;
  if (running) return t("status.started", { time: formatTimeOfDay(sessionStartedMs ?? s.nowMs, locale) });
  return t(elapsedMs > 0 ? "status.paused" : "status.ready");
}
