import { formatTimeOfDay, formatClock, formatDuration, formatDurationLong, lapProgress, dayRange, dayKey, weekDays } from "./time";

test("formatClock", () => { expect(formatClock(0)).toBe("0:00:00"); expect(formatClock(5_077_000)).toBe("1:24:37"); });
test("formatDuration tr/en", () => {
  expect(formatDuration(11_520_000, "tr")).toBe("3sa 12dk"); expect(formatDuration(11_520_000, "en")).toBe("3h 12m");
  expect(formatDuration(3_600_000, "tr")).toBe("1sa"); expect(formatDuration(2_700_000, "tr")).toBe("45dk");
  expect(formatDuration(45_000, "tr")).toBe("<1dk");
});
test("lapProgress wraps every hour", () => { expect(lapProgress(5_077_000)).toBeCloseTo(1477 / 3600, 5); expect(lapProgress(3_600_000)).toBe(0); });
test("dayRange and dayKey use local midnight", () => {
  const d = new Date(2026, 11, 16, 15, 0);
  expect(dayRange(d)).toEqual({ fromMs: new Date(2026, 11, 16).getTime(), toMs: new Date(2026, 11, 17).getTime() });
  expect(dayKey(d)).toBe("2026-12-16");
});

test("formatTimeOfDay uses 00 not 24 at midnight", () => {
  const ms = new Date(2026, 11, 16, 0, 5).getTime();
  expect(formatTimeOfDay(ms, "en")).toBe("00:05");
  expect(formatTimeOfDay(ms, "tr")).toBe("00:05");
});

test("weekDays starts on Monday at local midnight and covers 7 contiguous days", () => {
  const days = weekDays(new Date(2026, 11, 20, 15)); // a Sunday
  expect(days).toHaveLength(7);
  expect(days[0].fromMs).toBe(new Date(2026, 11, 14).getTime());
  days.forEach((d, i) => {
    expect(new Date(d.fromMs).getHours()).toBe(0);
    if (i < 6) expect(d.toMs).toBe(days[i + 1].fromMs);
  });
  expect(days[6].toMs).toBe(new Date(2026, 11, 21).getTime());
});

test("weekDays on a Monday starts that same day", () => {
  expect(weekDays(new Date(2026, 11, 14, 0, 5))[0].fromMs).toBe(new Date(2026, 11, 14).getTime());
});

test("formatDurationLong spells units out per locale", () => {
  expect(formatDurationLong(11_520_000, "tr")).toBe("3 saat 12 dakika");
  expect(formatDurationLong(11_520_000, "en")).toBe("3 hours 12 minutes");
  expect(formatDurationLong(4 * 3_600_000, "en")).toBe("4 hours");
});
