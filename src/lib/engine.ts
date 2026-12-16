import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type AppRef = { appKey: string; displayName: string };
export type TimerView = { kind: "free"; running: boolean; elapsedMs: number; sessionStartedMs: number | null };
export type Snapshot = {
  timer: TimerView;
  foreground: AppRef | null;
  away: "idle" | "locked" | null;
  trackingSupported: boolean;
  nowMs: number;
  seq: number;
};
export type DaySummary = { activeMs: number; idleMs: number };
export type AppUsage = { appKey: string; displayName: string; icon: string | null; ms: number };

export const engine = {
  start: () => invoke<Snapshot>("timer_start"),
  pause: () => invoke<Snapshot>("timer_pause"),
  toggle: () => invoke<Snapshot>("timer_toggle"),
  reset: () => invoke<Snapshot>("timer_reset"),
  daySummary: (fromMs: number, toMs: number) => invoke<DaySummary>("day_summary", { fromMs, toMs }),
  topApps: (fromMs: number, toMs: number, limit: number) => invoke<AppUsage[]>("top_apps", { fromMs, toMs, limit }),
  getNote: (day: string) => invoke<string>("get_note", { day }),
  setNote: (day: string, text: string) => invoke<null>("set_note", { day, text }),
  hideToTray: () => invoke<null>("hide_to_tray"),
  osName: () => invoke<"windows" | "macos" | "linux">("os_name"),
};

export function useSnapshot(): Snapshot | null {
  const [snap, setSnap] = useState<Snapshot | null>(null);

  useEffect(() => {
    let alive = true;
    // An engine-thread emit can arrive after a newer command result; keep only the newest.
    // seq, not nowMs: the wall clock can move backwards.
    const apply = (next: Snapshot) =>
      setSnap((cur) => (cur && cur.seq > next.seq ? cur : next));

    const unlisten = listen<Snapshot>("engine:snapshot", (e) => alive && apply(e.payload));
    invoke<Snapshot>("get_snapshot").then((s) => alive && apply(s)).catch(() => {});

    return () => {
      alive = false;
      unlisten.then((f) => f());
    };
  }, []);

  return snap;
}
