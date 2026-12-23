import { statusText } from "./status";
import { translate } from "../../lib/i18n";
import type { Snapshot } from "../../lib/engine";

const t = (k: string, v?: Record<string, string>) => translate("tr", k, v);
const at = new Date(2026, 11, 16, 13, 12).getTime();
const snap = (running: boolean, elapsedMs: number, sessionStartedMs: number | null): Snapshot => ({
  timer: { kind: "free", running, counting: running, elapsedMs, sessionStartedMs, focus: null },
  foreground: null, away: null, trackingSupported: true, nowMs: at + 60_000, seq: 1,
});

test("statusText variants", () => {
  expect(statusText(snap(true, 5000, at), t, "tr")).toBe("Sayıyor · başlangıç 13:12");
  expect(statusText(snap(true, 5000, null), t, "tr")).toBe("Sayıyor · başlangıç 13:13");
  expect(statusText(snap(false, 5000, null), t, "tr")).toBe("Duraklatıldı");
  expect(statusText(snap(false, 0, null), t, "tr")).toBe("Başlatmak için Boşluk");
});

test("statusText in a focus", () => {
  const f = (over: Partial<Snapshot["timer"]>, snapOver: Partial<Snapshot> = {}): Snapshot => ({
    ...snap(true, 5000, at),
    timer: { kind: "focus", running: true, counting: true, elapsedMs: 5000, sessionStartedMs: at, focus: { id: 1, preset: null, name: "Ders", goalMs: null }, ...over },
    foreground: { appKey: "Code.exe", displayName: "VS Code" },
    ...snapOver,
  });
  expect(statusText(f({}), t, "tr")).toBe("Sayıyor · VS Code");
  expect(statusText(f({ counting: false }), t, "tr")).toBe("Bekliyor · VS Code bu odakta sayılmıyor");
  expect(statusText(f({ counting: false }, { foreground: null }), t, "tr")).toBe("Bekliyor");
  expect(statusText(f({ counting: false }, { away: "idle" }), t, "tr")).toBe("Boştasın · sayaç bekliyor");
  expect(statusText(f({ counting: false }, { away: "locked" }), t, "tr")).toBe("Boştasın · sayaç bekliyor");
  expect(statusText(f({ running: false, counting: false }), t, "tr")).toBe("Duraklatıldı");
  // A focus' elapsed is today's total: only a session makes it "paused".
  expect(statusText(f({ running: false, counting: false, sessionStartedMs: null }), t, "tr")).toBe("Başlatmak için Boşluk");
  expect(statusText(f({ running: false, counting: false, elapsedMs: 0 }), t, "tr")).toBe("Duraklatıldı");
});
