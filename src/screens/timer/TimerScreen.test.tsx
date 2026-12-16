import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../../lib/i18n";
import TimerScreen from "./TimerScreen";
import { stubUnlisten, teardown } from "../../test/tauri";
import type { Snapshot } from "../../lib/engine";

const snap: Snapshot = {
  timer: { kind: "free", running: false, elapsedMs: 0, sessionStartedMs: null },
  foreground: null, away: null, trackingSupported: true, nowMs: new Date(2026, 11, 16, 10).getTime(), seq: 1,
};
let cmds: string[];
beforeEach(() => {
  cmds = [];
  mockIPC((cmd) => {
    cmds.push(cmd);
    if (cmd === "get_snapshot") return snap;
    if (cmd === "day_summary") return { activeMs: 0, idleMs: 0 };
    if (cmd === "top_apps") return [];
    if (cmd === "get_note") return "";
    return null;
  }, { shouldMockEvents: true });
  stubUnlisten();
});
afterEach(() => teardown(clearMocks));

const timerCmds = () => cmds.filter((c) => c.startsWith("timer_"));

test("Space toggles, R resets, ignored while typing", async () => {
  const user = userEvent.setup();
  render(<I18nProvider locale="tr"><TimerScreen /></I18nProvider>);
  await screen.findByText("Başlatmak için Boşluk");
  await user.keyboard(" ");
  expect(timerCmds()).toEqual(["timer_toggle"]);
  await user.keyboard("r");
  expect(timerCmds()).toEqual(["timer_toggle", "timer_reset"]);
  await user.click(screen.getByLabelText("Günün notu"));
  await user.keyboard(" r");
  expect(timerCmds()).toEqual(["timer_toggle", "timer_reset"]);
});

test("R works after a button click; Space on a focused button toggles once", async () => {
  const user = userEvent.setup();
  render(<I18nProvider locale="tr"><TimerScreen /></I18nProvider>);
  await screen.findByText("Başlatmak için Boşluk");
  const start = screen.getByRole("button", { name: "Başlat" });
  expect(start).toHaveAttribute("aria-keyshortcuts", "Space");
  await user.click(start);
  expect(timerCmds()).toEqual(["timer_toggle"]);
  await user.keyboard("r");
  expect(timerCmds()).toEqual(["timer_toggle", "timer_reset"]);
  await user.keyboard(" ");
  expect(timerCmds()).toEqual(["timer_toggle", "timer_reset", "timer_toggle"]);
  // The focused button handles Space itself: Space on Reset resets.
  screen.getByRole("button", { name: "Sıfırla" }).focus();
  await user.keyboard(" ");
  expect(timerCmds().at(-1)).toBe("timer_reset");
});
