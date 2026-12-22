import { render, screen } from "@testing-library/react";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { I18nProvider } from "../../lib/i18n";
import WeekCard from "./WeekCard";

afterEach(() => clearMocks());

const THU = new Date(2026, 11, 17, 10).getTime();
const FRI = new Date(2026, 11, 18, 10).getTime();

function setup(workMs: number) {
  const calls: number[] = [];
  mockIPC((cmd, args) => {
    if (cmd !== "day_summary") return null;
    calls.push((args as { fromMs: number }).fromMs);
    return { activeMs: workMs * 2, workMs, idleMs: 0 };
  });
  const ui = (nowMs: number) => <I18nProvider locale="tr"><WeekCard nowMs={nowMs} /></I18nProvider>;
  return { calls, ui, ...render(ui(THU)) };
}

test("queries past days and today only, sums the week, labels each day", async () => {
  const { calls } = setup(3_600_000);
  expect(await screen.findByText("Perşembe: 1sa")).toBeInTheDocument();
  expect(calls).toHaveLength(4);
  expect(screen.getByText("4sa")).toBeInTheDocument();
  expect(screen.queryByText(/^Cuma:/)).toBeNull();
});

test("an empty week draws no bars", async () => {
  const { container } = setup(0);
  expect(await screen.findByText("Perşembe: <1dk")).toBeInTheDocument();
  expect(container.querySelectorAll("[data-bar]")).toHaveLength(0);
  expect(screen.getByText("<1dk")).toBeInTheDocument();
});

test("moving to the next day re-queries and moves the highlight", async () => {
  const { calls, ui, rerender } = setup(3_600_000);
  await screen.findByText("Perşembe: 1sa");
  rerender(ui(FRI));
  expect(await screen.findByText("Cuma: 1sa")).toBeInTheDocument();
  expect(calls).toHaveLength(4 + 5);
  expect(screen.getByText("Cum").closest("li")).toHaveAttribute("data-today", "true");
  expect(screen.getByText("Per").closest("li")).not.toHaveAttribute("data-today");
});
