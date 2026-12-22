import { presetName, timerRing } from "./focus";
import { translate } from "./i18n";
import type { TimerView } from "./engine";

const H = 3_600_000;
const timer = (kind: "free" | "focus", elapsedMs: number, goalMs: number | null): TimerView => ({
  kind,
  running: true,
  counting: true,
  elapsedMs,
  sessionStartedMs: 0,
  focus: kind === "focus" ? { id: 1, preset: "work", name: null, goalMs } : null,
});

test("ring: goal progress, full after the goal, hourly lap without one", () => {
  expect(timerRing(timer("focus", 3.2 * H, 4 * H))).toEqual({ progress: expect.closeTo(0.8, 5), goalTick: true });
  expect(timerRing(timer("focus", 5 * H, 4 * H))).toEqual({ progress: 1, goalTick: true });
  expect(timerRing(timer("focus", 1.5 * H, null))).toEqual({ progress: 0.5, goalTick: false });
  expect(timerRing(timer("free", 1.5 * H, null))).toEqual({ progress: 0.5, goalTick: false });
});

test("presets are translated until renamed", () => {
  const tr = (k: string) => translate("tr", k);
  const en = (k: string) => translate("en", k);
  expect(presetName({ preset: "work", name: null }, tr)).toBe("Çalışma");
  expect(presetName({ preset: "work", name: null }, en)).toBe("Work");
  expect(presetName({ preset: "work", name: "Okul" }, tr)).toBe("Okul");
});
