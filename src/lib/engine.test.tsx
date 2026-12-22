import { vi } from "vitest";
import { renderHook, waitFor, act, cleanup } from "@testing-library/react";
import { mockIPC, clearMocks } from "@tauri-apps/api/mocks";
import { emit } from "@tauri-apps/api/event";
import { useSnapshot, type Snapshot } from "./engine";

const snap = (seq: number, nowMs = 1000): Snapshot => ({
  timer: { kind: "free", running: false, counting: false, elapsedMs: 0, sessionStartedMs: null, focus: null },
  foreground: null, away: null, trackingSupported: true, nowMs, seq,
});

let calls: string[];
let unregister: ReturnType<typeof vi.fn>;
beforeEach(() => {
  calls = [];
  mockIPC((cmd) => { calls.push(cmd); return cmd === "get_snapshot" ? snap(1) : null; }, { shouldMockEvents: true });
  unregister = vi.fn(); // the IPC mock does not implement it
  (window as unknown as { __TAURI_EVENT_PLUGIN_INTERNALS__: Record<string, unknown> }).__TAURI_EVENT_PLUGIN_INTERNALS__.unregisterListener = unregister;
});
afterEach(async () => { cleanup(); await new Promise((r) => setTimeout(r, 0)); clearMocks(); });

test("useSnapshot drops snapshots older than the last applied", async () => {
  const { result } = renderHook(() => useSnapshot());
  await waitFor(() => expect(result.current?.seq).toBe(1));
  await act(() => emit("engine:snapshot", snap(3)));
  expect(result.current?.seq).toBe(3);
  await act(() => emit("engine:snapshot", snap(2)));
  expect(result.current?.seq).toBe(3);
});

test("useSnapshot applies a newer seq after the clock moved backwards", async () => {
  const { result } = renderHook(() => useSnapshot());
  await waitFor(() => expect(result.current?.seq).toBe(1));
  await act(() => emit("engine:snapshot", snap(2, 5000)));
  await act(() => emit("engine:snapshot", snap(3, 2000)));
  expect(result.current).toMatchObject({ seq: 3, nowMs: 2000 });
});

test("useSnapshot unlistens on unmount", async () => {
  const { result, unmount } = renderHook(() => useSnapshot());
  await waitFor(() => expect(result.current).not.toBeNull());
  unmount();
  await waitFor(() => expect(unregister).toHaveBeenCalledWith("engine:snapshot", expect.anything()));
});
