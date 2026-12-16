import { formatTimeOfDay, formatClock, formatDuration, lapProgress, dayRange, dayKey } from "./time";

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
