import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../../lib/i18n";
import TimerScreen from "./TimerScreen";
import { stubUnlisten, teardown } from "../../test/tauri";
import type { Snapshot } from "../../lib/engine";

const snap: Snapshot = {
  timer: { kind: "free", running: false, counting: false, elapsedMs: 0, sessionStartedMs: null, focus: null },
  foreground: null, away: null, trackingSupported: true, nowMs: new Date(2026, 11, 16, 10).getTime(), seq: 1,
};
let cmds: string[];
let topAppsArgs: Record<string, unknown>[];
beforeEach(() => {
  cmds = [];
  topAppsArgs = [];
  mockIPC((cmd, args) => {
    cmds.push(cmd);
    if (cmd === "get_snapshot") return snap;
    if (cmd === "day_summary") return { activeMs: 0, workMs: 0, idleMs: 0 };
    if (cmd === "top_apps") { topAppsArgs.push(args as Record<string, unknown>); return []; }
    if (cmd === "get_note") return "";
    return null;
  }, { shouldMockEvents: true });
  stubUnlisten();
});
afterEach(() => teardown(clearMocks));

const timerCmds = () => cmds.filter((c) => c.startsWith("timer_"));

test("Space toggles, R resets, ignored while typing", async () => {
  const user = userEvent.setup();
  render(<I18nProvider locale="tr"><TimerScreen snap={snap} /></I18nProvider>);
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
  render(<I18nProvider locale="tr"><TimerScreen snap={snap} /></I18nProvider>);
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

test("home shows the layout C cards", async () => {
  render(<I18nProvider locale="tr"><TimerScreen snap={snap} /></I18nProvider>);
  expect(await screen.findByRole("heading", { name: "Bu hafta" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Bugün" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "En çok kullanılan" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Not" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Günün notu" })).toBeInTheDocument();
});

test("top apps lists up to 8 apps until the focus card takes its place", async () => {
  render(<I18nProvider locale="tr"><TimerScreen snap={snap} /></I18nProvider>);
  await screen.findByRole("heading", { name: "En çok kullanılan" });
  expect(topAppsArgs.at(-1)).toMatchObject({ limit: 8 });
});
