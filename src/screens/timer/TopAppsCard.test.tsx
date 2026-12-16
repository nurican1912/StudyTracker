import { render, screen } from "@testing-library/react";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../../lib/i18n";
import TopAppsCard from "./TopAppsCard";

afterEach(() => clearMocks());

test("top apps fall back to initials", async () => {
  mockIPC((cmd) => cmd === "top_apps"
    ? [{ appKey: "Code.exe", displayName: "Visual Studio Code", icon: null, ms: 7_800_000 }] : null);
  render(<I18nProvider locale="tr"><TopAppsCard fromMs={0} toMs={1} /></I18nProvider>);
  expect(await screen.findByText("VS")).toBeInTheDocument();
  expect(screen.getByText("2sa 10dk")).toBeInTheDocument();
});

test("empty list shows the empty text", async () => {
  mockIPC((cmd) => (cmd === "top_apps" ? [] : null));
  render(<I18nProvider locale="tr"><TopAppsCard fromMs={0} toMs={1} /></I18nProvider>);
  expect(await screen.findByText("Henüz veri yok")).toBeInTheDocument();
});
