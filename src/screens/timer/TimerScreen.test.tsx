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

test("top apps asks for the default 3 now that the focus card is here", async () => {
  render(<I18nProvider locale="tr"><TimerScreen snap={snap} /></I18nProvider>);
  await screen.findByRole("heading", { name: "En çok kullanılan" });
  expect(topAppsArgs.at(-1)).toMatchObject({ limit: 3 });
});

const H = 3_600_000;
const focusSnap: Snapshot = {
  ...snap,
  timer: {
    kind: "focus", running: true, counting: true, elapsedMs: 3.2 * H, sessionStartedMs: snap.nowMs - 1000,
    focus: { id: 2, preset: null, name: "Ders", goalMs: 4 * H },
  },
  foreground: { appKey: "Code.exe", displayName: "VS Code" },
};

test("a focus swaps Reset for Finish and names the ring in full", async () => {
  const user = userEvent.setup();
  render(<I18nProvider locale="tr"><TimerScreen snap={focusSnap} /></I18nProvider>);
  expect(screen.queryByRole("button", { name: "Sıfırla" })).toBeNull();
  expect(screen.getByRole("img", { name: "Ders bugün 3 saat 12 dakika, hedef 4 saat, yüzde 80" })).toBeInTheDocument();
  expect(screen.getByText("Sayıyor · VS Code")).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: "Odağı bitir" }));
  expect(timerCmds()).toEqual(["timer_finish"]);
});

test("the percent in the ring's sentence is rounded down exactly (57 of 100 minutes is 57)", () => {
  const min = 60_000;
  const s: Snapshot = {
    ...focusSnap,
    timer: { ...focusSnap.timer, elapsedMs: 57 * min, focus: { id: 2, preset: null, name: "Ders", goalMs: 100 * min } },
  };
  render(<I18nProvider locale="tr"><TimerScreen snap={s} /></I18nProvider>);
  expect(screen.getByRole("img", { name: /yüzde 57$/ })).toBeInTheDocument();
});
