import { render, screen } from "@testing-library/react";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import userEvent from "@testing-library/user-event";
import App from "./App";
import { stubUnlisten, teardown } from "./test/tauri";

beforeEach(() => {
  mockIPC((cmd) => (cmd === "os_name" ? "macos" : null), { shouldMockEvents: true });
  stubUnlisten();
});
afterEach(() => teardown(clearMocks));

test("renders the app shell", async () => {
  render(<App />);
  expect(screen.getByTestId("app-root")).toBeInTheDocument();
  await screen.findByRole("button", { name: /menu/i });
});

test("navigates between Sayac and Odaklar", async () => {
  location.hash = "";
  render(<App />);
  await userEvent.click(await screen.findByRole("link", { name: /Odaklar|Focuses/ }));
  expect(screen.getByRole("heading", { name: /Odaklar|Focuses/ })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Odaklar|Focuses/ })).toHaveAttribute("aria-current", "page");
  await userEvent.click(screen.getByRole("link", { name: /Sayaç|Timer/ }));
  expect(screen.getByRole("link", { name: /Sayaç|Timer/ })).toHaveAttribute("aria-current", "page");
  expect(screen.queryByRole("heading", { name: /Odaklar|Focuses/ })).toBeNull();
});
