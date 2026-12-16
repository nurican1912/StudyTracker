import { render, screen } from "@testing-library/react";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import App from "./App";

beforeEach(() => mockIPC((cmd) => (cmd === "os_name" ? "macos" : null)));
afterEach(() => clearMocks());

test("renders the app shell", async () => {
  render(<App />);
  expect(screen.getByTestId("app-root")).toBeInTheDocument();
  await screen.findByRole("button", { name: /menu/i });
});
