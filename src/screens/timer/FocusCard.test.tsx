import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../../lib/i18n";
import FocusCard from "./FocusCard";
import { stubUnlisten, teardown } from "../../test/tauri";
import type { Focus, TimerView } from "../../lib/engine";

const H = 3_600_000;
const focus = (id: number, name: string, todayMs: number, goalMs: number | null): Focus => ({
  id, preset: null, name, mode: "allow", goalMs, apps: [], categories: [], todayMs,
});
const focuses = [focus(2, "Ders", 1 * H, 4 * H), focus(3, "Kod", 600_000, null)];
const free: TimerView = { kind: "free", running: false, counting: false, elapsedMs: 0, sessionStartedMs: null, focus: null };
const inDers: TimerView = {
  kind: "focus", running: true, counting: true, elapsedMs: 3.2 * H, sessionStartedMs: 0,
  focus: { id: 2, preset: null, name: "Ders", goalMs: 4 * H },
};

let calls: { cmd: string; args: unknown }[];
beforeEach(() => {
  calls = [];
  mockIPC((cmd, args) => { calls.push({ cmd, args }); return null; }, { shouldMockEvents: true });
  stubUnlisten();
});
afterEach(() => teardown(clearMocks));

const ui = (timer: TimerView, supported = true, list: Focus[] | null = focuses) => (
  <I18nProvider locale="tr"><FocusCard timer={timer} supported={supported} focuses={list} onNew={() => {}} /></I18nProvider>
);

test("lists Serbest then the focuses; the selected row is pressed", () => {
  render(ui(inDers));
  const rows = screen.getAllByRole("button", { pressed: undefined }).filter((b) => b.hasAttribute("aria-pressed"));
  expect(rows.map((r) => r.textContent)).toEqual([
    "Serbest", expect.stringContaining("Ders"), expect.stringContaining("Kod"),
  ]);
  expect(screen.getByRole("button", { name: /Ders/ })).toHaveAttribute("aria-pressed", "true");
  expect(screen.getByRole("button", { name: /Serbest/ })).toHaveAttribute("aria-pressed", "false");
});

test("the selected focus shows the snapshot's time and its goal", () => {
  render(ui(inDers));
  expect(screen.getByText("3sa 12dk / 4sa")).toBeInTheDocument();
  expect(screen.getByText("10dk")).toBeInTheDocument();
});

test("clicking a row selects it without starting", async () => {
  const user = userEvent.setup();
  render(ui(free));
  await user.click(screen.getByRole("button", { name: /Ders/ }));
  expect(calls.find((c) => c.cmd === "timer_select")?.args).toEqual({ focusId: 2, start: false });
  await user.click(screen.getByRole("button", { name: /Serbest/ }));
  expect(calls.filter((c) => c.cmd === "timer_select").at(-1)?.args).toEqual({ focusId: null, start: false });
});

test("arrow keys move between rows and stop at the first", async () => {
  const user = userEvent.setup();
  render(ui(free));
  screen.getByRole("button", { name: /Serbest/ }).focus();
  await user.keyboard("{ArrowDown}");
  expect(screen.getByRole("button", { name: /Ders/ })).toHaveFocus();
  await user.keyboard("{ArrowUp}{ArrowUp}");
  expect(screen.getByRole("button", { name: /Serbest/ })).toHaveFocus();
});

test("unsupported systems disable focus rows and say why", () => {
  render(ui(free, false));
  expect(screen.getByRole("button", { name: /Ders/ })).toBeDisabled();
  expect(screen.getByRole("button", { name: /Yeni odak/ })).toBeDisabled();
  expect(screen.getByRole("button", { name: /Serbest/ })).toBeEnabled();
  expect(screen.getByText("Odaklar bu sistemde sayamaz")).toBeInTheDocument();
});
