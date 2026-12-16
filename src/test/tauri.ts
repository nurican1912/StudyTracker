// The IPC mock does not implement unregisterListener; components call it on unmount.
export function stubUnlisten() {
  (window as unknown as { __TAURI_EVENT_PLUGIN_INTERNALS__: Record<string, unknown> })
    .__TAURI_EVENT_PLUGIN_INTERNALS__.unregisterListener = () => {};
}

// Unmount first (unlisten needs the mock), let the unlisten promises settle, then drop the mock.
export async function teardown(clear: () => void) {
  const { cleanup } = await import("@testing-library/react");
  cleanup();
  await new Promise((r) => setTimeout(r, 0));
  clear();
}
