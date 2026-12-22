import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../lib/i18n";
import Sidebar from "./Sidebar";
import type { TimerView } from "../lib/engine";

let narrow: boolean;
let listeners: ((e: { matches: boolean }) => void)[];
const setNarrow = (v: boolean) => act(() => { narrow = v; listeners.forEach((l) => l({ matches: v })); });

beforeEach(() => {
  localStorage.clear();
  mockIPC(() => null);
  narrow = false;
  listeners = [];
  window.matchMedia = ((query: string) => ({
    get matches() { return narrow; },
    media: query,
    addEventListener: (_: string, l: never) => listeners.push(l),
    removeEventListener: (_: string, l: never) => { listeners = listeners.filter((x) => x !== l); },
  })) as unknown as typeof window.matchMedia;
});
afterEach(() => clearMocks());

const timer = (over: Partial<TimerView> = {}): TimerView => ({
  kind: "free", running: true, counting: true, elapsedMs: 11_525_000, sessionStartedMs: 1, focus: null, ...over,
});

function setup(route: "timer" | "focuses" = "timer", t: TimerView | null = null, locale: "en" | "tr" = "en") {
  const { container } = render(<I18nProvider locale={locale}><Sidebar route={route} timer={t} /></I18nProvider>);
  return container.querySelector("aside")!;
}

test("sidebar collapse persists", async () => {
  const root = setup();
  expect(root).toHaveAttribute("data-collapsed", "false");
  await userEvent.click(screen.getByRole("button", { name: "Collapse menu" }));
  expect(root).toHaveAttribute("data-collapsed", "true");
  expect(localStorage.getItem("st.sidebarCollapsed")).toBe("1");
  await userEvent.click(screen.getByRole("button", { name: "Expand menu" }));
  expect(root).toHaveAttribute("data-collapsed", "false");
  expect(localStorage.getItem("st.sidebarCollapsed")).toBe("0");
});

test("sidebar restores collapsed state from localStorage", () => {
  localStorage.setItem("st.sidebarCollapsed", "1");
  expect(setup()).toHaveAttribute("data-collapsed", "true");
});

test("narrow collapses without a toggle; leaving narrow restores the preference", async () => {
  localStorage.setItem("st.sidebarCollapsed", "0");
  const root = setup();
  setNarrow(true);
  expect(root).toHaveAttribute("data-collapsed", "true");
  expect(screen.queryByRole("button")).toBeNull();
  expect(localStorage.getItem("st.sidebarCollapsed")).toBe("0");
  setNarrow(false);
  expect(root).toHaveAttribute("data-collapsed", "false");
  expect(screen.getByRole("button", { name: "Collapse menu" })).toBeInTheDocument();
});

test("live time shows by Sayac on another page while running", () => {
  setup("focuses", timer(), "tr");
  expect(screen.getByRole("link", { name: /Sayaç/ })).toHaveTextContent("3:12:05");
  expect(screen.getByRole("link", { name: /Odaklar/ })).toHaveAttribute("aria-current", "page");
});

test("no live time when paused or on the timer page", () => {
  const { unmount } = render(<I18nProvider locale="tr"><Sidebar route="focuses" timer={timer({ running: false })} /></I18nProvider>);
  expect(screen.getByRole("link", { name: /Sayaç/ })).not.toHaveTextContent("3:12:05");
  unmount();
  setup("timer", timer(), "tr");
  expect(screen.getByRole("link", { name: /Sayaç/ })).not.toHaveTextContent("3:12:05");
});

test("collapsed shows a dot and the time in the title", () => {
  localStorage.setItem("st.sidebarCollapsed", "1");
  setup("focuses", timer(), "tr");
  expect(screen.getByTestId("live-dot")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Sayaç/ })).toHaveAttribute("title", "Sayaç · 3:12:05");
});
