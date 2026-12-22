import { translate, type Locale } from "./i18n";

const pad = (n: number) => String(n).padStart(2, "0");

export function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  return `${Math.floor(total / 3600)}:${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
}

export function formatDuration(ms: number, locale: Locale): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return translate(locale, "duration.lessThanMinute");
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const parts: string[] = [];
  if (h > 0) parts.push(`${h}${translate(locale, "duration.h")}`);
  if (m > 0) parts.push(`${m}${translate(locale, "duration.m")}`);
  return parts.join(" ");
}

/** "3 saat 12 dakika" / "3 hours 12 minutes"; for sentences read aloud. */
export function formatDurationLong(ms: number, locale: Locale): string {
  const minutes = Math.floor(ms / 60_000);
  const unit = (value: number, u: "hour" | "minute") =>
    new Intl.NumberFormat(locale, { style: "unit", unit: u, unitDisplay: "long" }).format(value);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const parts = [h > 0 && unit(h, "hour"), (m > 0 || h === 0) && unit(m, "minute")];
  return parts.filter(Boolean).join(" ");
}

export function formatTimeOfDay(ms: number, locale: Locale): string {
  return new Date(ms).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

export function lapProgress(ms: number): number {
  return (ms % 3_600_000) / 3_600_000;
}

export function dayRange(d: Date): { fromMs: number; toMs: number } {
  return {
    fromMs: new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(),
    toMs: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime(),
  };
}

export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// Monday-first week containing d; built from calendar dates so DST days keep their real length.
export function weekDays(d: Date): { fromMs: number; toMs: number }[] {
  const monday = d.getDate() - ((d.getDay() + 6) % 7);
  return Array.from({ length: 7 }, (_, i) => dayRange(new Date(d.getFullYear(), d.getMonth(), monday + i)));
}
