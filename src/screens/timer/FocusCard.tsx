import type { KeyboardEvent } from "react";
import { Plus, Target, Timer } from "lucide-react";
import { engine, type Focus, type TimerView } from "../../lib/engine";
import { presetName } from "../../lib/focus";
import { useI18n } from "../../lib/i18n";
import { navigate } from "../../lib/route";
import { formatDuration } from "../../lib/time";

const ROW = "grid w-full grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-x-2 rounded-md p-1.5 text-left text-[12.5px] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50";
const SELECTED = "bg-accent/10 text-accent";

export default function FocusCard({ timer, supported, focuses, onNew }: {
  timer: TimerView;
  supported: boolean;
  focuses: Focus[] | null;
  onNew: () => void;
}) {
  const { t, locale } = useI18n();
  const select = (id: number | null) => engine.select(id, false).catch(() => {});

  // Arrow keys move focus between rows; the rows stay in the tab order too.
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const rows = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button:not(:disabled)")];
    const next = rows[rows.indexOf(document.activeElement as HTMLButtonElement) + (e.key === "ArrowDown" ? 1 : -1)];
    e.preventDefault();
    next?.focus();
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-lg border border-border bg-card px-3.5 py-3">
      <div className="mb-2 flex items-baseline justify-between gap-2 text-[11.5px] text-muted-fg">
        <h2 className="font-medium">{t("focus.title")}</h2>
        <button
          type="button"
          onClick={() => navigate("focuses")}
          className="text-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          {t("focus.manage")}
        </button>
      </div>
      {!supported && <p className="mb-2 text-[12px] text-muted-fg">{t("focus.unsupported")}</p>}
      <div className="min-h-0 flex-1 overflow-y-auto" onKeyDown={onKeyDown}>
        <button
          type="button"
          aria-pressed={timer.kind === "free"}
          onClick={() => select(null)}
          className={`${ROW} ${timer.kind === "free" ? SELECTED : ""}`}
        >
          <Timer aria-hidden className="size-3.5" />
          <b className="truncate font-medium">{t("timer.free")}</b>
        </button>
        {focuses?.map((f) => {
          const selected = timer.focus?.id === f.id;
          // The running focus is the engine's number; the polled one lags up to 10 s.
          const ms = selected ? timer.elapsedMs : f.todayMs;
          return (
            <button
              key={f.id}
              type="button"
              disabled={!supported}
              aria-pressed={selected}
              onClick={() => select(f.id)}
              className={`${ROW} mt-0.5 ${selected ? SELECTED : ""}`}
            >
              <Target aria-hidden className="size-3.5" />
              <b className={`truncate ${selected ? "font-semibold" : "font-medium"}`}>{presetName(f, t)}</b>
              <span className="whitespace-nowrap tabular-nums text-muted-fg">
                {formatDuration(ms, locale)}
                {f.goalMs ? ` / ${formatDuration(f.goalMs, locale)}` : ""}
              </span>
              {f.goalMs && (
                <span aria-hidden className="col-span-2 col-start-2 mt-[5px] h-[3px] overflow-hidden rounded-sm bg-soft">
                  <span className="block h-full bg-accent" style={{ width: `${Math.min(ms / f.goalMs, 1) * 100}%` }} />
                </span>
              )}
            </button>
          );
        })}
      </div>
      <button
        type="button"
        disabled={!supported}
        onClick={onNew}
        className="mt-2 flex h-[30px] flex-none items-center justify-center gap-1.5 rounded-md border border-dashed border-border text-[12.5px] text-muted-fg hover:border-accent hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border disabled:hover:text-muted-fg"
      >
        <Plus aria-hidden className="size-3.5" />
        {t("focus.new")}
      </button>
    </section>
  );
}
