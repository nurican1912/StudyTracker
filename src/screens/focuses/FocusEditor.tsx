import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { engine, type AppChoice, type Category, type Focus } from "../../lib/engine";
import { presetName } from "../../lib/focus";
import { useI18n } from "../../lib/i18n";
import { AppIcon } from "../../components/AppIcon";
import { Dialog } from "../../components/Dialog";

const MAX_GOAL_MIN = 24 * 60;
const FOCUS_RING = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";
const INPUT = `h-8 rounded-[7px] border border-border bg-bg px-2.5 text-[12.5px] ${FOCUS_RING}`;
const BTN = `h-8 rounded-[7px] px-4 text-[12.5px] font-medium ${FOCUS_RING}`;
const LABEL = "text-[11.5px] font-medium text-muted-fg";

// Lowercase, and fold the Turkish dotted/dotless i; ö and ğ stay distinct.
const fold = (s: string) => s.toLowerCase().replace(/ı/g, "i").replace(/\u0307/g, "");
const digits = (s: string) => s.replace(/\D/g, "");

function toggled<T>(set: Set<T>, v: T): Set<T> {
  const next = new Set(set);
  if (!next.delete(v)) next.add(v);
  return next;
}

export default function FocusEditor({ focus, saveLabel, onClose, onSaved }: {
  focus: Focus | null;
  saveLabel: string;
  onClose: () => void;
  onSaved: (id: number) => void;
}) {
  const { t } = useI18n();
  const initialName = focus ? presetName(focus, t) : "";
  const goalMin = focus?.goalMs ? Math.round(focus.goalMs / 60_000) : 0;
  const [name, setName] = useState(initialName);
  const [mode, setMode] = useState(focus?.mode ?? "allow");
  const [appKeys, setAppKeys] = useState(() => new Set(focus?.apps.map((a) => a.appKey)));
  const [catIds, setCatIds] = useState(() => new Set(focus?.categories.map((c) => c.id)));
  const [tab, setTab] = useState<"apps" | "cats">("apps");
  const [query, setQuery] = useState("");
  const [hours, setHours] = useState(goalMin >= 60 ? String(Math.floor(goalMin / 60)) : "");
  const [minutes, setMinutes] = useState(goalMin % 60 ? String(goalMin % 60) : "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<AppChoice[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const nameRef = useRef<HTMLInputElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const hoursRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    engine.recentApps(100).then((a) => alive && setRecent(a)).catch(() => {});
    engine.listCategories().then((c) => alive && setCategories(c)).catch(() => {});
    return () => { alive = false; };
  }, []);

  // The focus's own apps first, then the recent ones; fixed so rows do not jump while ticking.
  const apps = useMemo(() => {
    const own = focus?.apps ?? [];
    const seen = new Set(own.map((a) => a.appKey));
    return [...own, ...recent.filter((a) => !seen.has(a.appKey))];
  }, [focus, recent]);

  const byId = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const covered = (id: number) => {
    for (let p = byId.get(id)?.parentId; p != null; p = byId.get(p)?.parentId) if (catIds.has(p)) return true;
    return false;
  };
  const ownCats = [...catIds].filter((id) => !covered(id));

  const q = fold(query);
  const shownApps = apps.filter((a) => fold(a.displayName).includes(q));
  const shownCats = categories.filter((c) => fold(presetName(c, t)).includes(q));

  const switchTab = (next: "apps" | "cats") => { setTab(next); setQuery(""); };

  const fail = (text: string, field: HTMLElement | null) => { setError(text); field?.focus(); };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    const total = Number(hours) * 60 + Number(minutes);
    if (!trimmed) return fail(t("editor.errName"), nameRef.current);
    if (mode === "allow" && appKeys.size + ownCats.length === 0) return fail(t("editor.errNone"), searchRef.current);
    if (total > MAX_GOAL_MIN) return fail(t("editor.errGoal"), hoursRef.current);
    setError(null);
    setBusy(true);
    try {
      const id = await engine.saveFocus(focus?.id ?? null, {
        name: focus?.preset && focus.name === null && trimmed === initialName ? null : trimmed,
        mode,
        goalMs: total > 0 ? total * 60_000 : null,
        apps: [...appKeys],
        categories: ownCats,
      });
      onSaved(id);
    } catch {
      setError(t("editor.errSave"));
    }
    setBusy(false);
  };

  const count = (n: number) => (n > 0 ? <> <span className="tabular-nums text-accent">{n}</span></> : null);
  const tabClass = (on: boolean) => `h-7 flex-1 rounded-[6px] text-[12px] font-medium ${FOCUS_RING} ${on ? "bg-card text-fg shadow-sm" : "text-muted-fg"}`;
  const segClass = "grid h-8 flex-1 cursor-pointer place-items-center text-[12.5px] peer-checked:bg-accent/10 peer-checked:font-medium peer-checked:text-accent peer-focus-visible:outline-2 peer-focus-visible:-outline-offset-2 peer-focus-visible:outline-accent";
  const ROW = "flex cursor-pointer items-center gap-2 rounded-md py-1.5 pr-2 text-[12.5px] has-[:disabled]:cursor-default has-[:disabled]:opacity-60";
  const CHECK = "size-3.5 flex-none accent-[var(--st-accent)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent";

  return (
    <Dialog label={t("editor.label")} onClose={onClose} className="w-[640px] max-w-[calc(100vw-48px)] max-h-[calc(100vh-48px)]">
      <form noValidate onSubmit={submit} className="flex max-h-[calc(100vh-48px)] flex-col gap-4 overflow-y-auto p-5">
        <h2 className="text-[15px] font-semibold">{focus ? t("editor.titleEdit") : t("focus.new")}</h2>
        <div className="grid grid-cols-[260px_minmax(0,1fr)] gap-5 max-[560px]:grid-cols-1">
          <div className="flex flex-col gap-4">
            <label className="flex flex-col gap-1.5">
              <span className={LABEL}>{t("editor.name")}</span>
              <input
                ref={nameRef}
                value={name}
                maxLength={60}
                placeholder={t("editor.namePh")}
                onChange={(e) => setName(e.target.value)}
                className={INPUT}
              />
            </label>
            <fieldset className="flex flex-col gap-1.5">
              <legend className={`${LABEL} mb-1.5`}>{t("editor.mode")}</legend>
              <div className="flex overflow-hidden rounded-[7px] border border-border">
                {(["allow", "deny"] as const).map((m) => (
                  <label key={m} className="relative flex flex-1">
                    <input
                      type="radio"
                      name="mode"
                      checked={mode === m}
                      onChange={() => setMode(m)}
                      className="peer sr-only"
                    />
                    <span className={segClass}>{t("editor." + m)}</span>
                  </label>
                ))}
              </div>
              <span className="text-[11.5px] text-muted-fg">{t(mode === "allow" ? "editor.allowHelp" : "editor.denyHelp")}</span>
            </fieldset>
            <div role="group" aria-labelledby="goal-label" className="flex flex-col gap-1.5">
              <span id="goal-label" className={LABEL}>{t("editor.goal")} <span className="font-normal">{t("editor.optional")}</span></span>
              <div className="flex items-center gap-1.5 text-[12px] text-muted-fg">
                <input ref={hoursRef} aria-label={t("editor.hours")} inputMode="numeric" value={hours} onChange={(e) => setHours(digits(e.target.value))} className={`${INPUT} w-16 text-fg`} />
                {t("duration.h")}
                <input aria-label={t("editor.minutes")} inputMode="numeric" value={minutes} onChange={(e) => setMinutes(digits(e.target.value))} className={`${INPUT} w-16 text-fg`} />
                {t("duration.m")}
              </div>
            </div>
          </div>
          <div className="flex min-h-0 flex-col gap-2">
            <div className="flex gap-1 rounded-lg bg-soft p-0.5">
              <button type="button" aria-pressed={tab === "apps"} onClick={() => switchTab("apps")} className={tabClass(tab === "apps")}>
                {t("editor.tabApps")}{count(appKeys.size)}
              </button>
              <button type="button" aria-pressed={tab === "cats"} onClick={() => switchTab("cats")} className={tabClass(tab === "cats")}>
                {t("editor.tabCats")}{count(ownCats.length)}
              </button>
            </div>
            <div className="relative">
              <Search aria-hidden className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-fg" />
              <input
                ref={searchRef}
                type="search"
                aria-label={t(tab === "apps" ? "editor.searchApps" : "editor.searchCats")}
                placeholder={t(tab === "apps" ? "editor.searchApps" : "editor.searchCats")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} // Enter here must not save a half-picked list
                className={`${INPUT} w-full pl-8`}
              />
            </div>
            <div className="h-[260px] min-h-[120px] overflow-y-auto rounded-lg border border-border p-1">
              {tab === "apps"
                ? shownApps.map((a) => (
                    <label key={a.appKey} className={`${ROW} pl-2`}>
                      <input type="checkbox" value={a.appKey} checked={appKeys.has(a.appKey)} onChange={() => setAppKeys(toggled(appKeys, a.appKey))} className={CHECK} />
                      <AppIcon app={a} />
                      <span className="truncate">{a.displayName}</span>
                    </label>
                  ))
                : shownCats.map((c) => (
                    <label key={c.id} className={ROW} style={{ paddingLeft: 8 + c.depth * 18 }}>
                      <input
                        type="checkbox"
                        value={c.id}
                        checked={catIds.has(c.id) || covered(c.id)}
                        disabled={covered(c.id)}
                        onChange={() => setCatIds(toggled(catIds, c.id))}
                        className={CHECK}
                      />
                      <i aria-hidden className="size-2.5 flex-none rounded-full" style={{ background: c.color }} />
                      <span className="truncate">{presetName(c, t)}</span>
                    </label>
                  ))}
              {(tab === "apps" ? shownApps : shownCats).length === 0 && (
                <p className="p-2 text-[12px] text-muted-fg">{t("editor.empty")}</p>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2">
          {error && <p role="alert" className="mr-auto text-[12px] text-fg">{error}</p>}
          <button type="button" onClick={onClose} className={`${BTN} border border-border`}>{t("editor.cancel")}</button>
          <button type="submit" disabled={busy} className={`${BTN} bg-accent text-on-accent disabled:opacity-50`}>{saveLabel}</button>
        </div>
      </form>
    </Dialog>
  );
}
