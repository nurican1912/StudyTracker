import { render, screen, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../lib/i18n";
import Sidebar from "./Sidebar";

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

function setup() {
  const { container } = render(<I18nProvider locale="en"><Sidebar /></I18nProvider>);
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

test("narrow collapses automatically, manual expand works, leaving narrow restores preference", async () => {
  const root = setup();
  setNarrow(true);
  expect(root).toHaveAttribute("data-collapsed", "true");
  expect(localStorage.getItem("st.sidebarCollapsed")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Expand menu" }));
  expect(root).toHaveAttribute("data-collapsed", "false");
  setNarrow(true);
  setNarrow(false);
  expect(root).toHaveAttribute("data-collapsed", "false"); // stored "0"
});
