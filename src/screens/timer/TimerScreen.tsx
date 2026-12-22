import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Pause, Play, RotateCcw, Square, Target, Timer } from "lucide-react";
import { engine, type Snapshot } from "../../lib/engine";
import { presetName, timerRing, useFocuses } from "../../lib/focus";
import { useI18n } from "../../lib/i18n";
import { dayKey, dayRange, formatClock, formatDuration, formatDurationLong, lapProgress } from "../../lib/time";
import { Ring } from "../../components/Ring";
import { IconButton } from "../../components/IconButton";
import { statusText } from "./status";
import FocusCard from "./FocusCard";
import TodayCard from "./TodayCard";
import TopAppsCard from "./TopAppsCard";
import WeekCard from "./WeekCard";
import { NoteField } from "./NoteField";
import FocusEditor from "../focuses/FocusEditor";

const TYPING_TARGET = "input,textarea,select,[contenteditable]";

export default function TimerScreen({ snap }: { snap: Snapshot | null }) {
  const { t, locale } = useI18n();
  const inFocus = snap?.timer.kind === "focus";
  // Reset does not exist in a focus; the key handler below is mounted once, so it reads this ref.
  const inFocusRef = useRef(inFocus);
  inFocusRef.current = inFocus;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (e.repeat || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest(TYPING_TARGET)) return;
      if (e.key === " ") {
        // A focused button already activates on Space; toggling here too would double it.
        if (target?.closest("button")) return;
        e.preventDefault();
        engine.toggle().catch(() => {});
      } else if ((e.key === "r" || e.key === "R") && !inFocusRef.current) {
        engine.reset().catch(() => {});
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { running, counting, elapsedMs, focus } = snap?.timer ?? { running: false, counting: false, elapsedMs: 0, focus: null };
  // Refetch when the selection changes so the row left behind shows its final time.
  const { focuses, reload } = useFocuses([focus?.id]);
  const [creating, setCreating] = useState(false);
  const now = snap ? new Date(snap.nowMs) : new Date();
  const day = dayKey(now);
  const { fromMs, toMs } = dayRange(now);
  const clock = formatClock(elapsedMs);
  const goal = focus?.goalMs ?? null;
  const ring = snap ? timerRing(snap.timer) : { progress: lapProgress(elapsedMs), goalTick: false };
  const percent = goal ? Math.floor((elapsedMs * 100) / goal) : 0;
  const goalHint = goal
    ? elapsedMs >= goal
      ? t("ring.goalDone", { goal: formatDuration(goal, locale) })
      : t("ring.goalHint", { goal: formatDuration(goal, locale), percent: String(percent), left: formatDuration(goal - elapsedMs, locale) })
    : null;
  const ringLabel = !focus
    ? t("ring.free", { time: clock })
    : goal
      ? t("ring.focus", { name: presetName(focus, t), time: formatDurationLong(elapsedMs, locale), goal: formatDurationLong(goal, locale), percent: String(percent) })
      : t("ring.focusNoGoal", { name: presetName(focus, t), time: formatDurationLong(elapsedMs, locale) });

  return (
    <div className="flex h-full flex-col px-6 pb-6 pt-2">
      {snap && !snap.trackingSupported && (
        <p className="mb-2 text-center text-[12px] text-muted-fg">{t("tracking.unsupported")}</p>
      )}
      <div className="grid min-h-0 flex-1 grid-cols-[clamp(200px,22%,250px)_minmax(0,1fr)_clamp(190px,23%,270px)] grid-rows-[minmax(0,1fr)_auto] gap-4">
        <div className="row-span-2 flex min-h-0 flex-col gap-2.5">
          <TodayCard fromMs={fromMs} toMs={toMs} />
          <FocusCard
            timer={snap?.timer ?? { kind: "free", running: false, counting: false, elapsedMs: 0, sessionStartedMs: null, focus: null }}
            supported={snap?.trackingSupported ?? true}
            focuses={focuses}
            onNew={() => setCreating(true)}
          />
        </div>
        <div className="flex min-h-0 flex-col items-center justify-center [container-type:size]">
          <div className="flex items-center gap-[7px] rounded-lg border border-border bg-card px-[11px] py-1.5 text-[12.5px] font-medium">
            {focus ? <Target aria-hidden className="size-3.5 flex-none" /> : <Timer aria-hidden className="size-3.5" />}
            {focus ? <span className="max-w-[180px] truncate">{presetName(focus, t)}</span> : t("timer.free")}
            {goal && <span className="whitespace-nowrap font-normal text-muted-fg">· {t("focus.goalLabel", { goal: formatDuration(goal, locale) })}</span>}
          </div>
          <div
            className="group relative mb-3.5 mt-[26px]"
            style={{ "--ring-size": "min(320px, 100cqw - 24px, 100cqh - 190px)" } as CSSProperties}
          >
            <Ring progress={ring.progress} goalTick={ring.goalTick} label={ringLabel}>
              <span className="tabular-nums">{clock}</span>
            </Ring>
            {goalHint && (
              <span
                aria-hidden
                className="pointer-events-none absolute left-1/2 top-[calc(100%+8px)] -translate-x-1/2 whitespace-nowrap rounded-[5px] bg-fg px-2 py-1 text-[11px] font-medium text-bg opacity-0 group-hover:opacity-100"
              >
                {goalHint}
              </span>
            )}
          </div>
          <div className="flex items-center justify-center gap-2 text-[12px] text-muted-fg">
            {(inFocus ? counting : running) && (
              <span
                aria-hidden
                className="size-[7px] flex-none rounded-full bg-accent shadow-[0_0_0_3px_color-mix(in_srgb,var(--st-accent)_15%,transparent)] dark:shadow-[0_0_0_3px_color-mix(in_srgb,var(--st-accent)_18%,transparent)]"
              />
            )}
            {snap ? statusText(snap, t, locale) : t("status.ready")}
          </div>
          <div className="mt-[18px] flex items-center justify-center gap-3.5">
            {inFocus ? (
              <IconButton label={t("action.finish")} onClick={() => engine.finish().catch(() => {})}>
                <Square aria-hidden className="size-[20px]" />
              </IconButton>
            ) : (
              <IconButton label={t("action.reset")} shortcut="R" onClick={() => engine.reset().catch(() => {})}>
                <RotateCcw aria-hidden className="size-[22px]" />
              </IconButton>
            )}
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
        <div className="flex min-h-0 flex-col gap-2.5">
          <WeekCard nowMs={snap?.nowMs ?? Date.now()} className="min-h-0 flex-1" />
          <TopAppsCard fromMs={fromMs} toMs={toMs} />
        </div>
        <div className="col-span-2 col-start-2 flex min-h-0 flex-col">
          <NoteField day={day} />
        </div>
      </div>
      {creating && (
        <FocusEditor
          focus={null}
          saveLabel={t("editor.saveSelect")}
          onClose={() => setCreating(false)}
          onSaved={(id) => {
            setCreating(false);
            engine.select(id, false).catch(() => {}).then(reload);
          }}
        />
      )}
    </div>
  );
}
