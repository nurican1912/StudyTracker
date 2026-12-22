import { render, screen } from "@testing-library/react";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../../lib/i18n";
import TodayCard from "./TodayCard";

afterEach(() => clearMocks());

test("splits the day into work, other active time and idle", async () => {
  const H = 3_600_000;
  mockIPC((cmd) => (cmd === "day_summary" ? { activeMs: 3 * H, workMs: 2 * H, idleMs: 1_800_000 } : null));
  render(<I18nProvider locale="tr"><TodayCard fromMs={0} toMs={1} /></I18nProvider>);
  expect(await screen.findByText("2sa")).toBeInTheDocument();
  expect(screen.getByText("Çalışma")).toBeInTheDocument();
  expect(screen.getByText("Çalışma dışı")).toBeInTheDocument();
  expect(screen.getByText("1sa")).toBeInTheDocument();
  expect(screen.getByText("30dk")).toBeInTheDocument();
});
