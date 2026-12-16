import { useEffect } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { engine, useSnapshot } from "../../lib/engine";
import { useI18n } from "../../lib/i18n";
import { dayKey, dayRange, formatClock, lapProgress } from "../../lib/time";
import { Ring } from "../../components/Ring";
import { IconButton } from "../../components/IconButton";
import { statusText } from "./status";
import TodayCard from "./TodayCard";
import TopAppsCard from "./TopAppsCard";
import { NoteField } from "./NoteField";

const TYPING_TARGET = "input,textarea,select,[contenteditable]";

export default function TimerScreen() {
  const { t, locale } = useI18n();
  const snap = useSnapshot();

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
    <div className="mx-auto flex w-full max-w-[560px] flex-col px-6 pb-[22px]">
      {snap && !snap.trackingSupported && (
        <p className="mb-2 text-center text-[12px] text-muted-fg">{t("tracking.unsupported")}</p>
      )}
      <div className="mx-auto flex items-center gap-[7px] rounded-lg border border-border bg-card px-[11px] py-1.5 text-[12.5px] font-medium">
        <Timer aria-hidden className="size-3.5" />
        {t("timer.free")}
      </div>
      <div className="mx-auto mb-3.5 mt-[26px]">
        <Ring progress={lapProgress(elapsedMs)} label={t("ring.free", { time: clock })}>
          <span className="text-[46px] font-light tabular-nums tracking-[-0.02em]">{clock}</span>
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
      <div className="mb-[22px] mt-[18px] flex items-center justify-center gap-3.5">
        <IconButton label={t("action.reset")} shortcut="R" onClick={() => engine.reset().catch(() => {})}>
          <RotateCcw aria-hidden className="size-[18px]" />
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
      <div className="grid grid-cols-2 gap-2.5">
        <TodayCard fromMs={fromMs} toMs={toMs} />
        <TopAppsCard fromMs={fromMs} toMs={toMs} />
      </div>
      <NoteField day={day} />
    </div>
  );
}
