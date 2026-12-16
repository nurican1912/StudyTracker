# Home Layout C Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the Sayaç screen as the approved three-column "layout C" with the turquoise palette, a "Bu hafta" chart, and a window that opens at screen proportion and scales up when large.

**Architecture:** The Tauri shell sizes the main window from the monitor's work area and sets the webview zoom on every resize. The UI's page zoom keeps all CSS px values fixed, so every size shows the same layout. The React screen becomes a CSS grid with clamped side columns and a ring sized by container query units. The week chart reuses the existing `day_summary` command once per day. No engine or database change.

**Tech Stack:** Tauri 2.13 (`WebviewWindow::set_zoom`, `Monitor::work_area`), React 19 + TS, Tailwind v4, Vitest + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-16-studytracker-v2-design.md` — §4.5, §5, §6.1, §6.2 (updated 2026-12-17). Mockup: `docs/superpowers/specs/assets/2026-12-17-home-layout-c-mockup.html` (open in a browser).

## Global Constraints

- The UI never counts time; the only interval is the existing 10 s query refresh (`usePolled`). Every duration comes from a snapshot or a query.
- UI text comes only from `src/locales/tr.json` and `src/locales/en.json`; both files keep identical keys. Dates and weekday names are formatted with `Intl` (as `formatTimeOfDay` already does). Code, comments and identifiers are English.
- No new dependencies (npm or cargo).
- Light theme tokens: `accent #0E7490 · on-accent #FFFFFF`, ring `#22D3EE → #0E7490`. Dark theme: `accent #22D3EE · on-accent #083344`, ring `#0E7490 → #67E8F9`. All other tokens stay as they are.
- Week chart: today's bar in accent with its weekday label in `fg` + medium weight; past days in `muted-fg`; future days empty.
- Columns: left `clamp(200px, 22%, 250px)`, right `clamp(190px, 23%, 270px)`, centre takes the rest. Ring diameter: the largest that fits the centre column and its height, at most 320px. Ring band stays 16px.
- UI zoom = `min(height / 760, width / 960)`, at least 1, at most 2 (logical px of the window's inner size).
- Window opens at 3/4 of the monitor's work area, centred, never smaller than 720×600 and never larger than the work area. Minimum window size 720×600.
- Every interactive element keeps a visible keyboard focus indicator; `prefers-reduced-motion` behaviour is unchanged.
- Cargo commands run with `export PATH="$HOME/.cargo/bin:$PATH"; export CARGO_TARGET_DIR=D:/studytracker-target` (C: is nearly full).
- Commit to the working branch only. Never push. Never commit anything under `.claude/`.

## Review Focus

1. **A 1080p laptop at 150% scaling (work area about 1280×672 logical):** the window opens at 960×600 inside the work area, and the home screen fits without scrolling. The same holds at the 720×600 minimum. Pinned by `open_size_is_three_quarters_of_work_area_within_limits` and the Task 3 visual check.
2. **A tall, narrow or minimized window:** zoom never makes the layout narrower than its 960px base, and minimizing (Windows reports 0×0) does not reset the zoom. Pinned by `zoom_follows_the_tighter_axis` and the zero-size guard in `apply_zoom`.
3. **Today is Sunday or Monday:** the week still starts on Monday. Pinned by the two `weekDays` tests.
4. **Midnight passes while the app is open:** the highlight moves to the new day and its data is queried. Pinned by `moving to the next day re-queries and moves the highlight`.
5. **Fresh install with no tracked time:** the chart draws no bars and no NaN heights, and the total reads "<1dk". Pinned by `an empty week draws no bars`.

---

### Task 1: Window opening size and UI zoom

**Files:**
- Create: `src-tauri/src/window.rs`
- Modify: `src-tauri/src/lib.rs` (add `mod window;`, call `fit_main_window` at the end of `setup`, handle `WindowEvent::Resized` in `on_window_event`)
- Modify: `src-tauri/tauri.conf.json` (main window: `"visible": false`, `"minHeight": 600`, fallback `"height": 640`)

**Interfaces:**
- Consumes: the existing `on_window_event` closure in `lib.rs` (it already filters `window.label() != "main"` and handles `CloseRequested`).
- Produces:
  - `pub fn ui_zoom(width: f64, height: f64) -> f64`
  - `pub fn initial_size(work_width: f64, work_height: f64) -> (f64, f64)`
  - `pub fn fit_main_window(window: &tauri::WebviewWindow)`
  - `pub fn apply_zoom(window: &tauri::Window, size: tauri::PhysicalSize<u32>)`

- [ ] **Step 1: Write the failing tests** at the bottom of `src-tauri/src/window.rs`

```rust
#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zoom_is_one_at_or_below_base_size() {
        assert_eq!(ui_zoom(960.0, 760.0), 1.0);
        assert_eq!(ui_zoom(720.0, 600.0), 1.0);
    }

    #[test]
    fn zoom_follows_the_tighter_axis() {
        assert!((ui_zoom(1920.0, 1040.0) - 1040.0 / 760.0).abs() < 1e-9);
        // tall, narrow window: width limits, so the layout never gets narrower than 960
        assert!((ui_zoom(1000.0, 1400.0) - 1000.0 / 960.0).abs() < 1e-9);
    }

    #[test]
    fn zoom_is_capped() {
        assert_eq!(ui_zoom(5120.0, 2800.0), 2.0);
    }

    #[test]
    fn open_size_is_three_quarters_of_work_area_within_limits() {
        assert_eq!(initial_size(1920.0, 1040.0), (1440.0, 780.0));
        assert_eq!(initial_size(1280.0, 672.0), (960.0, 600.0));
        // a work area below the minimum: never larger than the screen
        assert_eq!(initial_size(700.0, 500.0), (700.0, 500.0));
    }
}
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `cargo test -p studytracker window::`
Expected: FAIL to compile, `ui_zoom` / `initial_size` not found.

- [ ] **Step 3: Implement `window.rs`**

- Constants: `BASE_W = 960.0`, `BASE_H = 760.0`, `MAX_ZOOM = 2.0`, `MIN_W = 720.0`, `MIN_H = 600.0`, `OPEN_FRACTION = 0.75`.
- `ui_zoom`: `(height / BASE_H).min(width / BASE_W).clamp(1.0, MAX_ZOOM)`.
- `initial_size`: each axis is `(work * OPEN_FRACTION).max(MIN).min(work)`. Use `max` then `min`, not `f64::clamp`, which panics when the work area is smaller than the minimum.
- `fit_main_window`:
  - If `current_monitor()` returns a monitor, convert `work_area().size` to logical px with the monitor's `scale_factor()` and compute `initial_size`.
  - Then call `set_size(LogicalSize)`, `center()` and `set_zoom(ui_zoom(w, h))`.
  - Always call `show()` last, even with no monitor (e.g. Wayland returns none).
  - Ignore each call's `Result`. A failed resize must not stop the app; the config fallback size applies.
- `apply_zoom`:
  - Return early when width or height is 0 (a minimized window on Windows).
  - Otherwise convert to logical px with `window.scale_factor()` and call `set_zoom` on `window.app_handle().get_webview_window(window.label())`.
- In `lib.rs`:
  - At the end of `setup`, add `if let Some(w) = app.get_webview_window("main") { window::fit_main_window(&w); }`.
  - In `on_window_event` (after the label check), add `if let WindowEvent::Resized(size) = event { window::apply_zoom(window, *size); }`.

- [ ] **Step 4: Run the tests and the gates**

Run: `cargo test -p studytracker window::` → 4 passed.
Run: `cargo fmt --all --check && cargo clippy --workspace --all-targets -- -D warnings` → clean.

- [ ] **Step 5: Commit**

```bash
git add src-tauri/src/window.rs src-tauri/src/lib.rs src-tauri/tauri.conf.json
git commit -m "feat(shell): open at screen proportion and scale the UI with the window"
```

---

### Task 2: "Bu hafta" card

**Files:**
- Modify: `src/lib/time.ts` (add `weekDays`), `src/lib/time.test.ts`
- Create: `src/screens/timer/WeekCard.tsx`, `src/screens/timer/WeekCard.test.tsx`
- Modify: `src/locales/tr.json`, `src/locales/en.json`

**Interfaces:**
- Consumes: `engine.daySummary(fromMs, toMs): Promise<{ activeMs, idleMs }>`, `usePolled(query, deps)`, `formatDuration(ms, locale)`, `useI18n()` → `{ t, locale }`.
- Produces:
  - `weekDays(d: Date): { fromMs: number; toMs: number }[]`: 7 ranges, Monday first, each from local midnight to the next local midnight. Build them with `new Date(y, m, d + i)` so DST days come out 23 or 25 hours long.
  - `export default function WeekCard({ nowMs, className }: { nowMs: number; className?: string })`.
- Locale keys:

| Key | TR | EN |
|---|---|---|
| `week.title` | `Bu hafta` | `This week` |
| `week.dayValue` | `{day}: {time}` | `{day}: {time}` |

- [ ] **Step 1: Write the failing tests**

`src/lib/time.test.ts`:
```ts
test("weekDays starts on Monday at local midnight and covers 7 contiguous days", () => {
  const days = weekDays(new Date(2026, 11, 20, 15)); // a Sunday
  expect(days).toHaveLength(7);
  expect(days[0].fromMs).toBe(new Date(2026, 11, 14).getTime());
  days.forEach((d, i) => {
    expect(new Date(d.fromMs).getHours()).toBe(0);
    if (i < 6) expect(d.toMs).toBe(days[i + 1].fromMs);
  });
  expect(days[6].toMs).toBe(new Date(2026, 11, 21).getTime());
});

test("weekDays on a Monday starts that same day", () => {
  expect(weekDays(new Date(2026, 11, 14, 0, 5))[0].fromMs).toBe(new Date(2026, 11, 14).getTime());
});
```

`src/screens/timer/WeekCard.test.tsx` (mock `day_summary` with `mockIPC((cmd, args) => …)`, render inside `<I18nProvider locale="tr">`):
```ts
const THU = new Date(2026, 11, 17, 10).getTime();
const FRI = new Date(2026, 11, 18, 10).getTime();

test("queries past days and today only, sums the week, labels each day", async () => {
  // day_summary → { activeMs: 3_600_000, idleMs: 0 }, record each fromMs
  // render <WeekCard nowMs={THU} />
  expect(await screen.findByText("Perşembe: 1sa")).toBeInTheDocument();
  expect(calls).toHaveLength(4);                       // Mon–Thu, no future days
  expect(screen.getByText("4sa")).toBeInTheDocument();  // week total in the header
  expect(screen.queryByText(/^Cuma:/)).toBeNull();      // future days carry no value
});

test("an empty week draws no bars", async () => {
  // day_summary → { activeMs: 0, idleMs: 0 }
  // render <WeekCard nowMs={THU} />
  expect(await screen.findByText("Perşembe: <1dk")).toBeInTheDocument();
  expect(container.querySelectorAll("[data-bar]")).toHaveLength(0);
  expect(screen.getByText("<1dk")).toBeInTheDocument(); // total
});

test("moving to the next day re-queries and moves the highlight", async () => {
  // render <WeekCard nowMs={THU} />, await "Perşembe: 1sa", then rerender with nowMs={FRI}
  expect(await screen.findByText("Cuma: 1sa")).toBeInTheDocument();
  expect(calls).toHaveLength(4 + 5);
  expect(screen.getByText("Cum").closest("li")).toHaveAttribute("data-today", "true");
  expect(screen.getByText("Per").closest("li")).not.toHaveAttribute("data-today");
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- --run src/lib/time.test.ts src/screens/timer/WeekCard.test.tsx`
Expected: FAIL, `weekDays` is not exported and `./WeekCard` does not exist.

- [ ] **Step 3: Implement `weekDays` and `WeekCard`**

- **Query:** `usePolled` with deps `[days[0].fromMs, todayIndex]`, where `todayIndex = (now.getDay() + 6) % 7`. Query `day_summary` for days `0..=todayIndex` only, with one `Promise.all`; future days are `null`.
- **Card:** the same look as `TodayCard`: `rounded-lg border border-border bg-card px-3.5 py-3`, `flex flex-col min-h-0`, plus the `className` prop. The card fills its grid cell's height.
- **Header:** one line that never wraps. `<h2>` with `week.title` on the left, the week total (`formatDuration` of the sum) on the right, both `text-[11.5px] text-muted-fg`.
- **Plot:** a `<ul>` of 7 `<li>`.
  - Each `<li>` is a full-height column: a bar area that grows, then the short weekday label.
  - The bar area has a 1px `border-border` baseline at its bottom.
  - A day with a non-zero value draws one bar `div` with `data-bar`, width 100% up to 20px, `rounded-t` (4px), square at the baseline.
    - Height: `ms / max(HOUR_MS, largest day) * 100%`. The 1-hour floor keeps a few minutes from filling the plot.
    - Colour: `bg-accent` for today, `bg-muted-fg` for past days.
  - Today's `<li>` has `data-today="true"` and its label is `text-fg font-medium`; other labels are `text-muted-fg`.
  - Weekday labels: `Intl.DateTimeFormat(locale, { weekday: "short" })`, `aria-hidden`.
  - For past days and today, each `<li>` carries `title` and a `sr-only` span with `t("week.dayValue", { day: <long weekday>, time: formatDuration(ms) })`. The long weekday comes from `Intl` with `weekday: "long"`. The `title` gives the hover tooltip on the whole column, so the hit target is wider than the bar.

- [ ] **Step 4: Run the tests**

Run: `npm test -- --run` → all pass (including `locale files have identical keys`).
Run: `npm run check` → clean.

- [ ] **Step 5: Commit**

```bash
git add src/lib/time.ts src/lib/time.test.ts src/screens/timer/WeekCard.tsx src/screens/timer/WeekCard.test.tsx src/locales/tr.json src/locales/en.json
git commit -m "feat(ui): this-week chart card"
```

---

### Task 3: Layout C, turquoise palette, fluid ring, note card

**Files:**
- Modify: `src/styles/app.css` (tokens), `src/components/ring.css`
- Modify: `src/screens/timer/TimerScreen.tsx`, `src/screens/timer/NoteField.tsx`, `src/screens/timer/TopAppsCard.tsx`
- Modify: `src/locales/tr.json`, `src/locales/en.json`
- Test: `src/screens/timer/TimerScreen.test.tsx`

**Interfaces:**
- Consumes: `WeekCard({ nowMs, className })` from Task 2. The existing `TodayCard({ fromMs, toMs })` and `NoteField({ day })`, plus `TopAppsCard`.
- Produces:
  - `TopAppsCard({ fromMs, toMs, limit = 3, className })`.
  - CSS variable `--ring-size` read by `.st-ring` (default `240px`).
- Locale key: `note.title`, TR `Not`, EN `Note`.

- [ ] **Step 1: Write the failing tests** in `TimerScreen.test.tsx`. Reuse the file's `beforeEach` mock, and record `top_apps` args in it.

```ts
test("home shows the layout C cards", async () => {
  render(<I18nProvider locale="tr"><TimerScreen /></I18nProvider>);
  expect(await screen.findByRole("heading", { name: "Bu hafta" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Bugün" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "En çok kullanılan" })).toBeInTheDocument();
  expect(screen.getByRole("heading", { name: "Not" })).toBeInTheDocument();
  expect(screen.getByRole("textbox", { name: "Günün notu" })).toBeInTheDocument();
});

test("top apps lists up to 8 apps until the focus card takes its place", async () => {
  render(<I18nProvider locale="tr"><TimerScreen /></I18nProvider>);
  await screen.findByRole("heading", { name: "En çok kullanılan" });
  expect(topAppsArgs.at(-1)).toMatchObject({ limit: 8 });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npm test -- --run src/screens/timer/TimerScreen.test.tsx`
Expected: FAIL, no "Bu hafta" and no "Not" heading, and `limit` is 3.

- [ ] **Step 3: Implement**

- **`app.css`:** set the token values from Global Constraints. Light: `--st-accent`, `--st-on-accent`, `--st-g1`, `--st-g2`. Dark: the same four inside the existing `prefers-color-scheme: dark` block.
- **`ring.css`:**
  - `.st-ring` width and height become `var(--ring-size, 240px)`.
  - `.st-ring-center` font size becomes `calc(var(--ring-size, 240px) * 0.19)`.
  - Remove `text-[46px]` from the clock `<span>` in `TimerScreen`.
- **`TimerScreen`:** the root becomes a grid filling `main`'s height. Use `h-full`, `gap-4`, `px-6 pb-6 pt-2`, and the column template from Global Constraints with `minmax(0,1fr)` for the centre. Rows are `minmax(0,1fr) auto`.
  - **Left column** (`row-span-2`, flex column, `gap-2.5`): `TodayCard`, then `TopAppsCard` with `limit={8}` filling the remaining height. Add a one-line comment: until the focus card lands (plan 2), top apps sits here; it then moves under the week card with the default limit.
  - **Centre column** (row 1, `[container-type:size]`, flex column centred both ways): the unsupported-tracking notice, chip, ring, status line and buttons, unchanged.
    - The ring wrapper sets `--ring-size: min(320px, 100cqw - 24px, 100cqh - 190px)`.
    - 190px is the chip, gaps, status line and buttons. Tune it at the visual check so the ring never overlaps them.
  - **Right column** (row 1): `WeekCard` with `nowMs` from the snapshot (fall back to `Date.now()` before the first snapshot, as `now` does today). It fills the column height.
  - **Bottom row** (`col-start-2 col-span-2`): the note card.
  - Keyboard shortcuts and button wiring stay as they are.
- **`NoteField`:** render a card section, the same look as the other cards. It has an `<h2>` with `note.title` and the existing textarea filling the card.
  - The textarea keeps its `aria-label` and `placeholder`, all save behaviour, and a visible focus indicator.
  - It gets `rows={2}`, `resize-none`, and `overflow-auto` so a long note scrolls inside the card.
  - Remove the auto-grow `useLayoutEffect`.
- **`TopAppsCard`:** accept `limit` (default 3) and `className`; pass `limit` to `engine.topApps`.

- [ ] **Step 4: Run the tests and gates**

Run: `npm test -- --run` → all pass. Run: `npm run check` → clean. Run: `npm run build` → OK.

- [ ] **Step 5: Visual check**

Run `npm run tauri:dev`. Take screenshots with `powershell -File D:\st-run\shot.ps1`:
- at the opening size;
- at 720×600 (drag the window to its minimum);
- maximized.

Compare each with the mockup. Check:
- nothing scrolls;
- the ring is the largest element, its tick and caps are not clipped, and it never overlaps the buttons;
- card headers stay on one line;
- the maximized view looks the same as the opening view, only larger.

Report each screenshot's path in the task report.

- [ ] **Step 6: Commit**

```bash
git add src/styles/app.css src/components/ring.css src/screens/timer/TimerScreen.tsx src/screens/timer/TimerScreen.test.tsx src/screens/timer/NoteField.tsx src/screens/timer/TopAppsCard.tsx src/locales/tr.json src/locales/en.json
git commit -m "feat(ui): home layout C with turquoise palette and a fluid ring"
```
