import { useEffect, type CSSProperties } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { engine, type Snapshot } from "../../lib/engine";
import { useI18n } from "../../lib/i18n";
import { dayKey, dayRange, formatClock, lapProgress } from "../../lib/time";
import { Ring } from "../../components/Ring";
import { IconButton } from "../../components/IconButton";
import { statusText } from "./status";
import TodayCard from "./TodayCard";
import TopAppsCard from "./TopAppsCard";
import WeekCard from "./WeekCard";
import { NoteField } from "./NoteField";

const TYPING_TARGET = "input,textarea,select,[contenteditable]";

export default function TimerScreen({ snap }: { snap: Snapshot | null }) {
  const { t, locale } = useI18n();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.body.hasAttribute("data-modal-open")) return;
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(TYPING_TARGET)) return;
      if (e.key === " ") {
        // A focused button already activates on Space; toggling here too would double it.
        if (target?.closest("button")) return;
        e.preventDefault();
        engine.toggle().catch(() => {});
      } else if (e.key === "r" || e.key === "R") {
        engine.reset().catch(() => {});
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { running, elapsedMs } = snap?.timer ?? { running: false, elapsedMs: 0 };
  const now = snap ? new Date(snap.nowMs) : new Date();
  const day = dayKey(now);
  const { fromMs, toMs } = dayRange(now);
  const clock = formatClock(elapsedMs);

  return (
    <div className="flex h-full flex-col px-6 pb-6 pt-2">
      {snap && !snap.trackingSupported && (
        <p className="mb-2 text-center text-[12px] text-muted-fg">{t("tracking.unsupported")}</p>
      )}
      <div className="grid min-h-0 flex-1 grid-cols-[clamp(200px,22%,250px)_minmax(0,1fr)_clamp(190px,23%,270px)] grid-rows-[minmax(0,1fr)_auto] gap-4">
        {/* Until the focus card lands (plan 2), top apps sits here; it then moves under the week card with the default limit. */}
        <div className="row-span-2 flex min-h-0 flex-col gap-2.5">
          <TodayCard fromMs={fromMs} toMs={toMs} />
          <TopAppsCard fromMs={fromMs} toMs={toMs} limit={8} className="flex-1" />
        </div>
        <div className="flex min-h-0 flex-col items-center justify-center [container-type:size]">
          <div className="flex items-center gap-[7px] rounded-lg border border-border bg-card px-[11px] py-1.5 text-[12.5px] font-medium">
            <Timer aria-hidden className="size-3.5" />
            {t("timer.free")}
          </div>
          <div
            className="mb-3.5 mt-[26px]"
            style={{ "--ring-size": "min(320px, 100cqw - 24px, 100cqh - 190px)" } as CSSProperties}
          >
            <Ring progress={lapProgress(elapsedMs)} label={t("ring.free", { time: clock })}>
              <span className="tabular-nums">{clock}</span>
            </Ring>
          </div>
          <div className="flex items-center justify-center gap-2 text-[12px] text-muted-fg">
            {running && (
              <span
                aria-hidden
                className="size-[7px] flex-none rounded-full bg-accent shadow-[0_0_0_3px_color-mix(in_srgb,var(--st-accent)_15%,transparent)] dark:shadow-[0_0_0_3px_color-mix(in_srgb,var(--st-accent)_18%,transparent)]"
              />
            )}
            {snap ? statusText(snap, t, locale) : t("status.ready")}
          </div>
          <div className="mt-[18px] flex items-center justify-center gap-3.5">
            <IconButton label={t("action.reset")} shortcut="R" onClick={() => engine.reset().catch(() => {})}>
              <RotateCcw aria-hidden className="size-[22px]" />
            </IconButton>
            <IconButton
              primary
              label={t(running ? "action.pause" : "action.start")}
              shortcut="Space"
              shortcutLabel={t("key.space")}
              onClick={() => engine.toggle().catch(() => {})}
            >
              {running
                ? <Pause aria-hidden fill="currentColor" className="size-[22px]" />
                : <Play aria-hidden fill="currentColor" className="size-[22px]" />}
            </IconButton>
          </div>
        </div>
        <WeekCard nowMs={snap?.nowMs ?? Date.now()} className="min-h-0" />
        <div className="col-span-2 col-start-2 flex min-h-0 flex-col">
          <NoteField day={day} />
        </div>
      </div>
    </div>
  );
}
