import { engine } from "../../lib/engine";
import { useI18n } from "../../lib/i18n";
import { formatDuration } from "../../lib/time";
import { usePolled } from "../../lib/usePolled";

export default function TodayCard({ fromMs, toMs }: { fromMs: number; toMs: number }) {
  const { t, locale } = useI18n();
  const sum = usePolled(() => engine.daySummary(fromMs, toMs), [fromMs, toMs]);
  const row = (label: string, ms: number | undefined) => (
    <div className="flex items-center gap-2 py-[3px] text-[12.5px]">
      <b className="flex-1 font-medium">{label}</b>
      <em className="not-italic tabular-nums text-muted-fg">{formatDuration(ms ?? 0, locale)}</em>
    </div>
  );
  return (
    <section className="rounded-lg border border-border bg-card px-3.5 py-3">
      <h2 className="mb-2 text-[11.5px] font-medium text-muted-fg">{t("today.title")}</h2>
      {row(t("today.work"), sum?.workMs)}
      {row(t("today.other"), sum ? sum.activeMs - sum.workMs : undefined)}
      {row(t("today.idle"), sum?.idleMs)}
    </section>
  );
}
