import { vi } from "vitest";
import { renderHook, waitFor, act, cleanup } from "@testing-library/react";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { emit } from "@tauri-apps/api/event";
import { useSnapshot, type Snapshot } from "./engine";

const snap = (nowMs: number): Snapshot => ({
  timer: { kind: "free", running: false, elapsedMs: 0, sessionStartedMs: null },
  foreground: null, away: null, trackingSupported: true, nowMs,
});

let calls: string[];
let unregister: ReturnType<typeof vi.fn>;
beforeEach(() => {
  calls = [];
  mockIPC((cmd) => { calls.push(cmd); return cmd === "get_snapshot" ? snap(100) : null; }, { shouldMockEvents: true });
  unregister = vi.fn(); // the IPC mock does not implement it
  (window as unknown as { __TAURI_EVENT_PLUGIN_INTERNALS__: Record<string, unknown> }).__TAURI_EVENT_PLUGIN_INTERNALS__.unregisterListener = unregister;
});
afterEach(async () => { cleanup(); await new Promise((r) => setTimeout(r, 0)); clearMocks(); });

test("useSnapshot drops snapshots older than the last applied", async () => {
  const { result } = renderHook(() => useSnapshot());
  await waitFor(() => expect(result.current?.nowMs).toBe(100));
  await act(() => emit("engine:snapshot", snap(200)));
  expect(result.current?.nowMs).toBe(200);
  await act(() => emit("engine:snapshot", snap(150)));
  expect(result.current?.nowMs).toBe(200);
});

test("useSnapshot unlistens on unmount", async () => {
  const { result, unmount } = renderHook(() => useSnapshot());
  await waitFor(() => expect(result.current).not.toBeNull());
  unmount();
  await waitFor(() => expect(unregister).toHaveBeenCalledWith("engine:snapshot", expect.anything()));
});
