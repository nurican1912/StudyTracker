import { engine } from "../../lib/engine";
import { useI18n } from "../../lib/i18n";
import { formatDuration, weekDays } from "../../lib/time";
import { usePolled } from "../../lib/usePolled";

const HOUR_MS = 3_600_000;

export default function WeekCard({ nowMs, className = "" }: { nowMs: number; className?: string }) {
  const { t, locale } = useI18n();
  const now = new Date(nowMs);
  const days = weekDays(now);
  const todayIndex = (now.getDay() + 6) % 7;
  const sums = usePolled(
    () => Promise.all(days.slice(0, todayIndex + 1).map((d) => engine.daySummary(d.fromMs, d.toMs))),
    [days[0].fromMs, todayIndex],
  );
  // Position decides past/today/future, not the result: the previous week's array may be stale for a moment.
  const values = days.map((_, i) => (i <= todayIndex ? (sums?.[i]?.workMs ?? 0) : null));
  const total = values.reduce<number>((a, v) => a + (v ?? 0), 0);
  const scale = Math.max(HOUR_MS, ...values.map((v) => v ?? 0));
  const short = new Intl.DateTimeFormat(locale, { weekday: "short" });
  const long = new Intl.DateTimeFormat(locale, { weekday: "long" });
  return (
    <section className={`flex min-h-0 flex-col rounded-lg border border-border bg-card px-3.5 py-3 ${className}`}>
      <div className="mb-2 flex items-baseline justify-between gap-2 whitespace-nowrap text-[11.5px] text-muted-fg">
        <h2 className="font-medium">{t("week.title")}</h2>
        <span className="tabular-nums">{formatDuration(total, locale)}</span>
      </div>
      <ul className="flex min-h-0 flex-1 gap-1.5">
        {days.map((d, i) => {
          const ms = values[i];
          const today = i === todayIndex;
          const text = ms === null ? undefined : t("week.dayValue", { day: long.format(d.fromMs), time: formatDuration(ms, locale) });
          return (
            <li
              key={d.fromMs}
              title={text}
              data-today={today ? "true" : undefined}
              className="flex min-w-0 flex-1 flex-col"
            >
              {text && <span className="sr-only">{text}</span>}
              <div className="relative min-h-0 flex-1 border-b border-border">
                {ms !== null && ms > 0 && (
                  <div
                    data-bar
                    className={`absolute bottom-0 left-1/2 w-full max-w-5 -translate-x-1/2 rounded-t ${today ? "bg-accent" : "bg-muted-fg"}`}
                    style={{ height: `${(ms / scale) * 100}%` }}
                  />
                )}
              </div>
              <span aria-hidden className={`mt-1 text-center text-[10px] tracking-tight ${today ? "font-medium text-fg" : "text-muted-fg"}`}>
                {short.format(d.fromMs)}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
