import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../lib/i18n";
import Sidebar from "./Sidebar";

beforeEach(() => { localStorage.clear(); mockIPC(() => null); });
afterEach(() => clearMocks());

function setup() {
  return render(<I18nProvider locale="en"><Sidebar /></I18nProvider>);
}

test("sidebar collapse persists", async () => {
  const { container } = setup();
  const root = container.querySelector("aside")!;
  expect(root).toHaveAttribute("data-collapsed", "false");
  await userEvent.click(screen.getByRole("button", { name: "Collapse menu" }));
  expect(root).toHaveAttribute("data-collapsed", "true");
  expect(localStorage.getItem("st.sidebarCollapsed")).toBe("1");
  await userEvent.click(screen.getByRole("button", { name: "Expand menu" }));
  expect(root).toHaveAttribute("data-collapsed", "false");
  expect(localStorage.getItem("st.sidebarCollapsed")).toBe("0");
});
