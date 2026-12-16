import { render, screen, waitFor } from "@testing-library/react";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../lib/i18n";
import TitleBar from "./TitleBar";

afterEach(() => clearMocks());
const setup = (os: string) => {
  let asked = false;
  mockIPC((cmd) => { if (cmd === "os_name") { asked = true; return os; } return null; });
  render(<I18nProvider locale="en"><TitleBar /></I18nProvider>);
  return () => asked;
};

test("window controls appear on windows", async () => {
  setup("windows");
  expect(await screen.findByRole("button", { name: "Minimize" })).toBeInTheDocument();
});

test("no window controls on macos", async () => {
  const asked = setup("macos");
  await waitFor(() => expect(asked()).toBe(true));
  await new Promise((r) => setTimeout(r, 20)); // let os_name resolve into state
  expect(screen.queryByRole("button", { name: "Minimize" })).not.toBeInTheDocument();
});
