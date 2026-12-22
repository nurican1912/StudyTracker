import { render, screen, act, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { emit } from "@tauri-apps/api/event";
import { I18nProvider } from "../lib/i18n";
import App from "../App";
import CloseNoticeDialog from "./CloseNoticeDialog";
import { teardown } from "../test/tauri";

let cmds: string[];
let unregister: ReturnType<typeof vi.fn>;
beforeEach(() => {
  cmds = [];
  mockIPC((cmd) => {
    cmds.push(cmd);
    if (cmd === "os_name") return "windows";
    if (cmd === "top_apps") return [];
    if (cmd === "day_summary") return { activeMs: 0, workMs: 0, idleMs: 0 };
    if (cmd === "get_note") return "";
    return null;
  }, { shouldMockEvents: true });
  unregister = vi.fn();
  (window as unknown as { __TAURI_EVENT_PLUGIN_INTERNALS__: Record<string, unknown> })
    .__TAURI_EVENT_PLUGIN_INTERNALS__.unregisterListener = unregister;
});
afterEach(() => teardown(clearMocks));

const open = async () => {
  await act(async () => { await emit("app:close-notice"); });
  return screen.findByRole("dialog");
};

test("opens, focuses OK, and OK hides to tray", async () => {
  render(<I18nProvider locale="tr"><CloseNoticeDialog /></I18nProvider>);
  await open();
  const ok = screen.getByRole("button", { name: "Tamam" });
  expect(ok).toHaveFocus();
  expect(screen.getByRole("dialog")).toHaveAccessibleName(/arka planda/);
  await userEvent.click(ok);
  expect(cmds).toContain("hide_to_tray");
  expect(screen.queryByRole("dialog")).toBeNull();
});

test("Esc with focus elsewhere hides to tray and returns focus", async () => {
  render(<I18nProvider locale="tr"><button>before</button><CloseNoticeDialog /></I18nProvider>);
  const before = screen.getByRole("button", { name: "before" });
  before.focus();
  await open();
  (document.activeElement as HTMLElement).blur();
  // jsdom does not turn Escape into the dialog's cancel event, so send it.
  fireEvent(screen.getByRole("dialog"), new Event("cancel", { cancelable: true }));
  expect(cmds).toContain("hide_to_tray");
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(before).toHaveFocus();
});

test("Tab stays on OK", async () => {
  render(<I18nProvider locale="tr"><CloseNoticeDialog /></I18nProvider>);
  await open();
  await userEvent.tab();
  expect(screen.getByRole("button", { name: "Tamam" })).toHaveFocus();
});

test("Space and R do not reach the timer while open", async () => {
  render(<App />);
  await screen.findByRole("img"); // timer ring: screen mounted
  await open();
  (document.activeElement as HTMLElement).blur();
  await userEvent.keyboard(" r");
  expect(cmds.filter((c) => c.startsWith("timer_"))).toEqual([]);
});

test("listener is removed on unmount", async () => {
  const { unmount } = render(<I18nProvider locale="tr"><CloseNoticeDialog /></I18nProvider>);
  await act(async () => {});
  unmount();
  await vi.waitFor(() => expect(unregister).toHaveBeenCalledWith("app:close-notice", expect.anything()));
});
