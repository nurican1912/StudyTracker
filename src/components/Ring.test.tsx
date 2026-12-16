import { render, screen, act } from "@testing-library/react";
import { Ring } from "./Ring";

const reduceMotion = (reduce: boolean) => {
  window.matchMedia = ((query: string) => ({
    matches: reduce,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
};

afterEach(() => {
  vi.useRealTimers();
  reduceMotion(false);
});

test("maps progress to --deg and exposes label", () => {
  render(<Ring progress={0.25} label="Oturum süresi 0:15:00">x</Ring>);
  const el = screen.getByRole("img", { name: "Oturum süresi 0:15:00" });
  expect(el.style.getPropertyValue("--deg")).toBe("90deg");
});

test("clamps progress to [0, 1]", () => {
  const { rerender } = render(<Ring progress={2} label="l">x</Ring>);
  expect(screen.getByRole("img").style.getPropertyValue("--deg")).toBe("360deg");
  rerender(<Ring progress={-1} label="l">x</Ring>);
  expect(screen.getByRole("img").style.getPropertyValue("--deg")).toBe("0deg");
});

test("hides caps at zero", () => {
  const { rerender } = render(<Ring progress={0} label="l">x</Ring>);
  expect(screen.getByRole("img")).toHaveAttribute("data-empty", "true");
  rerender(<Ring progress={0.1} label="l">x</Ring>);
  expect(screen.getByRole("img")).not.toHaveAttribute("data-empty");
});

test("goal tick only when asked", () => {
  const { rerender } = render(<Ring progress={0.5} label="l">x</Ring>);
  expect(screen.queryByTestId("goal-tick")).toBeNull();
  rerender(<Ring progress={0.5} label="l" goalTick>x</Ring>);
  expect(screen.getByTestId("goal-tick")).toBeInTheDocument();
});

test("wrap animates, then clears after 600 ms", () => {
  vi.useFakeTimers();
  const { rerender } = render(<Ring progress={0.99} label="l">x</Ring>);
  rerender(<Ring progress={0.01} label="l">x</Ring>);
  expect(screen.getByRole("img")).toHaveAttribute("data-wrapping", "true");
  act(() => { vi.advanceTimersByTime(600); });
  expect(screen.getByRole("img")).not.toHaveAttribute("data-wrapping");
});

test("no wrap animation under reduced motion", () => {
  reduceMotion(true);
  const { rerender } = render(<Ring progress={0.99} label="l">x</Ring>);
  rerender(<Ring progress={0.01} label="l">x</Ring>);
  expect(screen.getByRole("img")).not.toHaveAttribute("data-wrapping");
});
