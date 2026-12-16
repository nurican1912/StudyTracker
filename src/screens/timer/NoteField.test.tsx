import { vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../../lib/i18n";
import { NoteField } from "./NoteField";

let calls: { cmd: string; args: unknown }[];
beforeEach(() => {
  calls = [];
  mockIPC((cmd, args) => { calls.push({ cmd, args }); return cmd === "get_note" ? "" : null; });
});
afterEach(() => { vi.useRealTimers(); clearMocks(); });

const ui = (day: string) => <I18nProvider locale="tr"><NoteField day={day} /></I18nProvider>;
const sets = () => calls.filter((c) => c.cmd === "set_note").map((c) => c.args);

test("note saves after debounce and on blur", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  render(ui("2026-12-16"));
  const box = await screen.findByLabelText("Günün notu");
  await user.type(box, "abc");
  expect(sets()).toEqual([]);
  await act(async () => { await vi.advanceTimersByTimeAsync(600); });
  expect(sets()).toEqual([{ day: "2026-12-16", text: "abc" }]);
  await user.type(box, "d");
  await user.tab();
  expect(sets()).toEqual([{ day: "2026-12-16", text: "abc" }, { day: "2026-12-16", text: "abcd" }]);
});

test("day_change_flushes_pending_text_to_previous_day", async () => {
  const user = userEvent.setup();
  const { rerender } = render(ui("2026-12-16"));
  await user.type(await screen.findByLabelText("Günün notu"), "late");
  rerender(ui("2026-12-17"));
  await vi.waitFor(() => expect(calls.filter((c) => c.cmd === "get_note").length).toBe(2));
  expect(sets()).toEqual([{ day: "2026-12-16", text: "late" }]);
  expect(calls.filter((c) => c.cmd === "get_note").at(-1)?.args).toEqual({ day: "2026-12-17" });
});

test("pending text is flushed on unmount", async () => {
  const user = userEvent.setup();
  const { unmount } = render(ui("2026-12-16"));
  await user.type(await screen.findByLabelText("Günün notu"), "bye");
  unmount();
  expect(sets()).toEqual([{ day: "2026-12-16", text: "bye" }]);
});

test("typing is blocked until the stored note has loaded", async () => {
  let release!: (v: string) => void;
  mockIPC((cmd, args) => {
    calls.push({ cmd, args });
    return cmd === "get_note" ? new Promise<string>((r) => { release = r; }) : null;
  });
  const user = userEvent.setup();
  render(ui("2026-12-16"));
  const box = await screen.findByLabelText("Günün notu");
  expect(box).toHaveAttribute("readonly");
  await user.type(box, "oops");
  expect(box).toHaveValue("");
  await act(async () => { release("stored"); });
  expect(box).toHaveValue("stored");
  expect(box).not.toHaveAttribute("readonly");
  expect(sets()).toEqual([]);
});

test("a failed load stays read-only and never saves", async () => {
  mockIPC((cmd, args) => {
    calls.push({ cmd, args });
    if (cmd === "get_note") return Promise.reject("boom");
    return null;
  });
  const user = userEvent.setup();
  const { unmount } = render(ui("2026-12-16"));
  const box = await screen.findByLabelText("Günün notu");
  await user.type(box, "x");
  unmount();
  expect(sets()).toEqual([]);
});
