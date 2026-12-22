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
