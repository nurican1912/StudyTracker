import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

export type AppRef = { appKey: string; displayName: string };
export type FocusRef = { id: number; preset: string | null; name: string | null; goalMs: number | null };
export type TimerView = {
  kind: "free" | "focus"; running: boolean; counting: boolean; elapsedMs: number;
  sessionStartedMs: number | null; focus: FocusRef | null;
};
export type Snapshot = {
  timer: TimerView;
  foreground: AppRef | null;
  away: "idle" | "locked" | null;
  trackingSupported: boolean;
  nowMs: number;
  seq: number;
};
export type DaySummary = { activeMs: number; workMs: number; idleMs: number };
export type AppUsage = { appKey: string; displayName: string; icon: string | null; ms: number };
export type Category = { id: number; parentId: number | null; depth: number; preset: string | null; name: string | null; color: string };
export type AppChoice = { appKey: string; displayName: string; icon: string | null };
export type Focus = {
  id: number; preset: string | null; name: string | null; mode: "allow" | "deny"; goalMs: number | null;
  apps: AppChoice[]; categories: Category[]; todayMs: number;
};
export type FocusInput = { name: string | null; mode: "allow" | "deny"; goalMs: number | null; apps: string[]; categories: number[] };

export const engine = {
  start: () => invoke<Snapshot>("timer_start"),
  pause: () => invoke<Snapshot>("timer_pause"),
  toggle: () => invoke<Snapshot>("timer_toggle"),
  reset: () => invoke<Snapshot>("timer_reset"),
  select: (focusId: number | null, start: boolean) => invoke<Snapshot>("timer_select", { focusId, start }),
  finish: () => invoke<Snapshot>("timer_finish"),
  listFocuses: () => invoke<Focus[]>("list_focuses"),
  saveFocus: (id: number | null, input: FocusInput) => invoke<number>("save_focus", { id, input }),
  deleteFocus: (id: number) => invoke<Snapshot>("delete_focus", { id }),
  listCategories: () => invoke<Category[]>("list_categories"),
  recentApps: (limit: number) => invoke<AppChoice[]>("recent_apps", { limit }),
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
