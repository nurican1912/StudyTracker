import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowRight, Ellipsis, Pencil, Play, Trash2 } from "lucide-react";
import type { Focus } from "../../lib/engine";
import { presetName } from "../../lib/focus";
import { useI18n } from "../../lib/i18n";
import { formatDuration } from "../../lib/time";
import { AppIcon } from "../../components/AppIcon";

const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
// No colour or padding here: each variant sets its own, so no two utilities ever compete for one property.
const BTN = `flex h-8 items-center justify-center gap-1.5 rounded-[7px] border text-[12.5px] font-medium ${FOCUS_RING} disabled:cursor-not-allowed disabled:opacity-50`;
const NEUTRAL = `${BTN} border-border bg-card`;
const PRIMARY = `${BTN} border-transparent bg-accent px-3 text-on-accent`;
const ITEM = "flex w-full items-center gap-2 rounded-[5px] px-2 py-1.5 text-left text-[12.5px] hover:bg-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";

export default function FocusTile({ focus, running, todayMs, supported, onStart, onGoTimer, onEdit, onDelete }: {
  focus: Focus;
  running: boolean;
  todayMs: number;
  supported: boolean;
  onStart: () => void;
  onGoTimer: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t, locale } = useI18n();
  const name = presetName(focus, t);
  const [open, setOpen] = useState(false);
  const moreRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const hasItems = focus.apps.length + focus.categories.length > 0;

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    // On click, not pointerdown: the browser moves focus after pointerdown and would undo ours.
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || moreRef.current?.contains(target)) return;
      setOpen(false);
      if (document.activeElement === document.body) moreRef.current?.focus();
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [open]);

  const close = () => {
    setOpen(false);
    moreRef.current?.focus();
  };
  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const items = [...e.currentTarget.querySelectorAll<HTMLButtonElement>("button")];
    const at = items.indexOf(document.activeElement as HTMLButtonElement);
    items[(at + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length].focus();
  };
  const pick = (action: () => void) => () => {
    close();
    action();
  };

  return (
    <section className={`relative flex min-h-[172px] flex-col gap-2.5 rounded-lg border bg-card px-3.5 py-3 ${running ? "border-accent" : "border-border"}`}>
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{name}</h2>
        {running && (
          <span className="flex items-center gap-1.5 text-[11px] font-medium text-accent">
            <span aria-hidden className="size-[7px] rounded-full bg-accent" />
            {t("focuses.running")}
          </span>
        )}
      </div>
      <div className="flex min-h-[22px] flex-wrap items-center gap-[5px]">
        {focus.mode === "deny" && (
          <span className="text-[11.5px] text-muted-fg">{t(hasItems ? "focuses.except" : "focuses.allApps")}</span>
        )}
        {focus.apps.map((a) => (
          <span key={a.appKey} className="flex items-center gap-[5px] rounded-[5px] border border-border px-1.5 py-0.5 text-[11.5px]">
            <AppIcon app={a} />
            {a.displayName}
          </span>
        ))}
        {focus.categories.map((c) => (
          <span key={c.id} className="flex items-center gap-[5px] rounded-[5px] border border-border px-1.5 py-0.5 text-[11.5px]">
            <span aria-hidden className="size-2 flex-none rounded-full" style={{ background: c.color }} />
            {presetName(c, t)}
          </span>
        ))}
      </div>
      <div>
        <div className="flex justify-between text-[12px]">
          <span>
            <b className="font-semibold tabular-nums">{formatDuration(todayMs, locale)}</b>{" "}
            <span className="text-muted-fg">{t("focuses.today")}</span>
          </span>
          {focus.goalMs && <span className="text-muted-fg">{t("focus.goalLabel", { goal: formatDuration(focus.goalMs, locale) })}</span>}
        </div>
        {focus.goalMs && (
          <div aria-hidden className="mt-[5px] h-[3px] overflow-hidden rounded-sm bg-soft">
            <div className="h-full bg-accent" style={{ width: `${Math.min(todayMs / focus.goalMs, 1) * 100}%` }} />
          </div>
        )}
      </div>
      <div className="mt-auto flex gap-2">
        {running ? (
          <button type="button" onClick={onGoTimer} className={`${NEUTRAL} flex-1 px-3`}>
            {t("focuses.goTimer")}
            <ArrowRight aria-hidden className="size-3.5" />
          </button>
        ) : (
          <button
            type="button"
            disabled={!supported}
            onClick={onStart}
            className={`${PRIMARY} flex-1`}
          >
            <Play aria-hidden className="size-3.5" fill="currentColor" />
            {t("action.start")}
          </button>
        )}
        <button
          ref={moreRef}
          type="button"
          aria-label={t("focuses.more", { name })}
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className={`${NEUTRAL} w-8`}
        >
          <Ellipsis aria-hidden className="size-4" />
        </button>
      </div>
      {open && (
        <div
          ref={menuRef}
          role="menu"
          onKeyDown={onMenuKey}
          className="absolute bottom-[50px] right-3.5 z-10 min-w-[130px] rounded-[7px] border border-border bg-card p-1 shadow-lg"
        >
          <button type="button" role="menuitem" onClick={pick(onEdit)} className={ITEM}>
            <Pencil aria-hidden className="size-3.5" />
            {t("focuses.edit")}
          </button>
          <button type="button" role="menuitem" onClick={pick(onDelete)} className={`${ITEM} text-danger`}>
            <Trash2 aria-hidden className="size-3.5" />
            {t("focuses.delete")}
          </button>
        </div>
      )}
    </section>
  );
}
