//! Engine: one tick samples the platform, feeds tracker and timer, returns a snapshot.
use crate::categories::Categorizer;
use crate::db::Db;
use crate::focus::{self, AppChoice, FocusInfo, FocusInput, FocusRule, focus_day_ms};
use crate::platform::{ForegroundApp, Platform};
use crate::time::{Clock, Millis};
use crate::timer::{Timer, recover_dangling_sessions};
use crate::tracker::{AwayReason, Sample, Tracker};
use anyhow::{Context, Result, bail};
use rusqlite::{OptionalExtension, params};
use std::collections::HashSet;
use std::sync::Arc;

pub struct EngineConfig {
    pub idle_threshold_ms: Millis,
}

impl Default for EngineConfig {
    fn default() -> Self {
        Self {
            idle_threshold_ms: 300_000,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum TimerKind {
    Free,
    Focus,
}

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusRef {
    pub id: i64,
    pub preset: Option<String>,
    pub name: Option<String>,
    pub goal_ms: Option<Millis>,
}

#[derive(Clone, Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerView {
    pub kind: TimerKind,
    pub running: bool,
    pub counting: bool,
    pub elapsed_ms: Millis,
    pub session_started_ms: Option<Millis>,
    pub focus: Option<FocusRef>,
}

#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRef {
    pub app_key: String,
    pub display_name: String,
}

#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    pub timer: TimerView,
    pub foreground: Option<AppRef>,
    pub away: Option<AwayReason>,
    pub tracking_supported: bool,
    pub now_ms: Millis,
    /// Creation order; the UI keeps the highest, since `now_ms` can move backwards.
    pub seq: u64,
}

/// The selected focus; loaded on select, reloaded when it is saved.
struct ActiveFocus {
    info: FocusRef,
    rule: FocusRule,
    cats: Categorizer,
    today_ms: Millis,
}

impl ActiveFocus {
    fn load(db: &Db, id: i64) -> Result<ActiveFocus> {
        let info = db
            .conn()
            .query_row(
                "SELECT preset, name, goal_ms FROM focuses WHERE id = ?1 AND deleted_ms IS NULL",
                [id],
                |r| {
                    Ok(FocusRef {
                        id,
                        preset: r.get(0)?,
                        name: r.get(1)?,
                        goal_ms: r.get(2)?,
                    })
                },
            )
            .optional()?
            .context("no such focus")?;
        Ok(ActiveFocus {
            info,
            rule: FocusRule::load(db, id)?,
            cats: Categorizer::load(db)?,
            today_ms: 0,
        })
    }
}

pub struct Engine {
    db: Db,
    platform: Box<dyn Platform>,
    clock: Arc<dyn Clock>,
    tracker: Tracker,
    timer: Timer,
    /// `None` on Serbest; otherwise the focus `timer` writes to.
    focus: Option<ActiveFocus>,
    attempted_icons: HashSet<String>,
    /// The last app in front, skipping our own windows.
    foreground: Option<ForegroundApp>,
    /// Our own app key, once seen in front.
    own_key: Option<String>,
    away: Option<AwayReason>,
    seq: u64,
}

impl Engine {
    pub fn new(
        db: Db,
        platform: Box<dyn Platform>,
        clock: Arc<dyn Clock>,
        config: EngineConfig,
    ) -> Result<Engine> {
        recover_dangling_sessions(&db)?;
        Ok(Engine {
            db,
            platform,
            clock,
            tracker: Tracker::new(config.idle_threshold_ms),
            timer: Timer::free(),
            focus: None,
            attempted_icons: HashSet::new(),
            foreground: None,
            own_key: None,
            away: None,
            seq: 0,
        })
    }

    pub fn tick(&mut self) -> Result<Snapshot> {
        let now = self.clock.now_ms();
        let mut cut_from = None;
        if self.platform.tracking_supported() {
            let fg = self.platform.foreground();
            match &fg {
                Some(f) if f.own => self.own_key = Some(f.app_key.clone()),
                _ => self.foreground = fg.clone(),
            }
            let sample = Sample {
                now,
                fg: fg.clone(),
                idle_ms: self.platform.idle_ms(),
                locked: self.platform.screen_locked(),
            };
            let step = self.tracker.step(&self.db, &sample)?;
            self.away = step.away;
            cut_from = step.cut_from;
            // Only an active tick guarantees the `apps` row exists.
            if let (None, Some(f)) = (self.away, fg)
                && self.attempted_icons.insert(f.app_key.clone())
                && let Some(icon) = self.platform.app_icon(&f.app_key)
            {
                self.db.conn().execute(
                    "UPDATE apps SET icon = ?1 WHERE app_key = ?2",
                    params![icon, f.app_key],
                )?;
            }
        }
        self.timer.tick(&self.db, now, self.counting())?;
        // Serbest keeps idle and locked time.
        if let Some(since) = cut_from.filter(|_| self.focus.is_some()) {
            self.timer.cut(&self.db, since)?;
        }
        self.snapshot_at(now)
    }

    pub fn start(&mut self) -> Result<Snapshot> {
        let now = self.clock.now_ms();
        self.timer.start(&self.db, now, self.counting())?;
        self.snapshot_at(now)
    }

    pub fn pause(&mut self) -> Result<Snapshot> {
        let now = self.clock.now_ms();
        self.timer.pause(&self.db, now)?;
        self.snapshot_at(now)
    }

    pub fn toggle(&mut self) -> Result<Snapshot> {
        if self.timer.is_running() {
            self.pause()
        } else {
            self.start()
        }
    }

    /// Serbest only; a focus has no reset.
    pub fn reset(&mut self) -> Result<Snapshot> {
        let now = self.clock.now_ms();
        if self.focus.is_none() {
            self.timer.close(&self.db, now)?;
        }
        self.snapshot_at(now)
    }

    /// Another target saves the current session; the new timer runs if `start` or the old one ran.
    pub fn select(&mut self, focus_id: Option<i64>, start: bool) -> Result<Snapshot> {
        let now = self.clock.now_ms();
        if focus_id == self.timer.focus_id() {
            return if start {
                self.start()
            } else {
                self.snapshot_at(now)
            };
        }
        // Load first, so a failure leaves the current timer as it was.
        let focus = match focus_id {
            Some(_) if !self.platform.tracking_supported() => {
                bail!("a focus needs foreground tracking, which is not supported here")
            }
            Some(id) => Some(ActiveFocus::load(&self.db, id)?),
            None => None,
        };
        let run = start || self.timer.is_running();
        self.timer.close(&self.db, now)?;
        self.timer = match &focus {
            Some(f) => Timer::focus(f.info.id, f.info.name.clone()),
            None => Timer::free(),
        };
        self.focus = focus;
        if run {
            self.timer.start(&self.db, now, self.counting())?;
        }
        self.snapshot_at(now)
    }

    /// Saves the focus session and returns to a paused, zeroed Serbest.
    pub fn finish_focus(&mut self) -> Result<Snapshot> {
        let now = self.clock.now_ms();
        if self.focus.is_some() {
            self.timer.close(&self.db, now)?;
            self.timer = Timer::free();
            self.focus = None;
        }
        self.snapshot_at(now)
    }

    pub fn save_focus(&mut self, id: Option<i64>, input: &FocusInput) -> Result<i64> {
        let id = focus::save_focus(&self.db, id, input)?;
        if let Some(f) = self.focus.as_mut().filter(|f| f.info.id == id) {
            *f = ActiveFocus {
                today_ms: f.today_ms,
                ..ActiveFocus::load(&self.db, id)?
            };
            // An open session keeps the name it began with.
            if self.timer.session_started_ms().is_none() {
                self.timer = Timer::focus(id, f.info.name.clone());
            }
        }
        Ok(id)
    }

    pub fn delete_focus(&mut self, id: i64) -> Result<Snapshot> {
        if self.timer.focus_id() == Some(id) {
            self.finish_focus()?;
        }
        let now = self.clock.now_ms();
        focus::delete_focus(&self.db, id, now)?;
        self.snapshot_at(now)
    }

    pub fn list_focuses(&self) -> Result<Vec<FocusInfo>> {
        focus::list_focuses(&self.db, self.clock.now_ms())
    }

    pub fn recent_apps(&self, limit: u32) -> Result<Vec<AppChoice>> {
        focus::recent_apps(&self.db, self.own_key.as_deref(), limit)
    }

    /// Serbest always counts while running; a focus only by its rule, while not away.
    fn counting(&self) -> bool {
        self.focus.as_ref().is_none_or(|f| {
            self.away.is_none()
                && self
                    .foreground
                    .as_ref()
                    .is_some_and(|a| f.rule.counts(&f.cats, a))
        })
    }

    /// Refreshes today's focus total for `now`, then takes a snapshot.
    fn snapshot_at(&mut self, now: Millis) -> Result<Snapshot> {
        if let Some(f) = &mut self.focus {
            f.today_ms = focus_day_ms(&self.db, f.info.id, &self.db.local_day(now)?.key)?;
        }
        Ok(self.snapshot())
    }

    pub fn snapshot(&mut self) -> Snapshot {
        self.seq += 1;
        let focus = self.focus.as_ref();
        Snapshot {
            timer: TimerView {
                kind: if focus.is_some() {
                    TimerKind::Focus
                } else {
                    TimerKind::Free
                },
                running: self.timer.is_running(),
                counting: self.timer.is_counting(),
                elapsed_ms: focus.map_or(self.timer.elapsed_ms(), |f| f.today_ms),
                session_started_ms: self.timer.session_started_ms(),
                focus: focus.map(|f| f.info.clone()),
            },
            foreground: self.foreground.as_ref().map(|f| AppRef {
                app_key: f.app_key.clone(),
                display_name: f.display_name.clone(),
            }),
            away: self.away,
            tracking_supported: self.platform.tracking_supported(),
            now_ms: self.clock.now_ms(),
            seq: self.seq,
        }
    }

    /// Saves the session and closes open spans; a second call changes nothing.
    pub fn shutdown(&mut self) -> Result<()> {
        let now = self.clock.now_ms();
        self.timer.close(&self.db, now)?;
        self.tracker.finish(&self.db, now)
    }

    pub fn db(&self) -> &Db {
        &self.db
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::focus::FocusMode;
    use crate::testing::{FakeClock, FakeState, app, own_app};
    use std::sync::Mutex;

    fn engine() -> (Engine, FakeClock, Arc<Mutex<FakeState>>) {
        let clock = FakeClock::new(1_000_000);
        let (platform, state) = crate::testing::FakePlatform::new();
        let engine = Engine::new(
            Db::open_in_memory().unwrap(),
            Box::new(platform),
            Arc::new(clock.clone()),
            EngineConfig::default(),
        )
        .unwrap();
        (engine, clock, state)
    }

    fn ticks(e: &mut Engine, c: &FakeClock, n: usize) -> Snapshot {
        let mut snap = e.snapshot();
        for _ in 0..n {
            c.advance(1000);
            snap = e.tick().unwrap();
        }
        snap
    }

    fn count(e: &Engine, sql: &str) -> i64 {
        e.db().conn().query_row(sql, [], |r| r.get(0)).unwrap()
    }

    fn front(s: &Arc<Mutex<FakeState>>, key: &str, name: &str) {
        s.lock().unwrap().fg = Some(app(key, name, ""));
    }

    const OPEN_SESSIONS: &str = "SELECT COUNT(*) FROM timer_sessions WHERE end_ms IS NULL";

    /// Code in front with fresh input, one tick, then `target` selected and started.
    fn running_with_code(target: Option<i64>) -> (Engine, FakeClock, Arc<Mutex<FakeState>>) {
        let (mut e, c, s) = engine();
        front(&s, "Code.exe", "Visual Studio Code");
        s.lock().unwrap().idle_ms = Some(0);
        ticks(&mut e, &c, 1);
        e.select(target, true).unwrap();
        (e, c, s)
    }

    fn named(name: &str) -> FocusInput {
        FocusInput {
            name: Some(name.into()),
            mode: FocusMode::Deny,
            goal_ms: None,
            apps: vec![],
            categories: vec![],
        }
    }

    #[test]
    fn snapshot_reflects_timer_and_foreground() {
        let (mut e, c, s) = engine();
        s.lock().unwrap().fg = Some(app("Code.exe", "Code", "main.rs"));
        e.start().unwrap();
        let snap = ticks(&mut e, &c, 3);
        assert!(snap.timer.running);
        assert_eq!(snap.timer.elapsed_ms, 3000);
        assert_eq!(snap.foreground.unwrap().app_key, "Code.exe");
    }

    #[test]
    fn free_timer_ignores_idle_and_lock() {
        let (mut e, c, s) = engine();
        s.lock().unwrap().fg = Some(app("Code.exe", "Code", "t"));
        e.start().unwrap();
        for i in 1..=400 {
            c.advance(1000);
            s.lock().unwrap().idle_ms = Some(i * 1000);
            e.tick().unwrap();
        }
        s.lock().unwrap().locked = Some(true);
        let snap = ticks(&mut e, &c, 10);
        assert_eq!(snap.timer.elapsed_ms, 410_000);
        assert_eq!(snap.away, Some(AwayReason::Locked));
    }

    #[test]
    fn icon_is_requested_once_per_new_app() {
        let (mut e, c, s) = engine();
        {
            let mut st = s.lock().unwrap();
            st.fg = Some(app("Code.exe", "Code", "t"));
            st.icons
                .insert("Code.exe".into(), "data:image/png;base64,AA".into());
        }
        ticks(&mut e, &c, 3);
        assert_eq!(s.lock().unwrap().icon_requests, vec!["Code.exe"]);
        let icon: String = e
            .db()
            .conn()
            .query_row("SELECT icon FROM apps WHERE app_key='Code.exe'", [], |r| {
                r.get(0)
            })
            .unwrap();
        assert_eq!(icon, "data:image/png;base64,AA");
    }

    #[test]
    fn unsupported_platform_skips_tracking() {
        let (mut e, c, s) = engine();
        {
            let mut st = s.lock().unwrap();
            st.supported = false;
            st.fg = Some(app("Code.exe", "Code", "t"));
        }
        e.start().unwrap();
        let snap = ticks(&mut e, &c, 3);
        assert_eq!(count(&e, "SELECT COUNT(*) FROM window_spans"), 0);
        assert!(!snap.tracking_supported);
        assert!(snap.foreground.is_none());
        assert_eq!(snap.timer.elapsed_ms, 3000);
    }

    #[test]
    fn every_snapshot_gets_a_higher_seq() {
        let (mut e, c, _s) = engine();
        let a = e.snapshot().seq;
        let b = e.start().unwrap().seq;
        c.advance(1000);
        let d = e.tick().unwrap().seq;
        assert!(a < b && b < d);
    }

    #[test]
    fn toggle_starts_then_pauses() {
        let (mut e, c, _s) = engine();
        assert!(e.toggle().unwrap().timer.running);
        ticks(&mut e, &c, 2);
        let snap = e.toggle().unwrap();
        assert!(!snap.timer.running);
        assert_eq!(snap.timer.elapsed_ms, 2000);
    }

    #[test]
    fn shutdown_saves_running_session_and_closes_spans() {
        let (mut e, c, s) = engine();
        s.lock().unwrap().fg = Some(app("Code.exe", "Code", "t"));
        e.start().unwrap();
        ticks(&mut e, &c, 1);
        e.shutdown().unwrap();
        assert_eq!(
            count(
                &e,
                "SELECT COUNT(*) FROM timer_sessions WHERE end_ms IS NULL"
            ),
            0
        );
        assert_eq!(count(&e, "SELECT COUNT(*) FROM timer_sessions"), 1);
        e.shutdown().unwrap();
        assert_eq!(count(&e, "SELECT COUNT(*) FROM timer_sessions"), 1);
    }

    #[test]
    fn focus_counts_listed_apps_and_waits_for_others() {
        let (mut e, c, s) = running_with_code(Some(1));
        let snap = ticks(&mut e, &c, 5);
        assert_eq!(snap.timer.kind, TimerKind::Focus);
        assert_eq!(snap.timer.elapsed_ms, 5000);
        assert!(snap.timer.counting);
        front(&s, "steam.exe", "Steam");
        let snap = ticks(&mut e, &c, 5);
        assert_eq!(snap.timer.elapsed_ms, 6000);
        assert!(snap.timer.running && !snap.timer.counting);
        assert_eq!(snap.foreground.unwrap().display_name, "Steam");
        front(&s, "Code.exe", "Visual Studio Code");
        assert_eq!(ticks(&mut e, &c, 3).timer.elapsed_ms, 8000);
    }

    #[test]
    fn own_window_keeps_the_previous_verdict() {
        let (mut e, c, s) = running_with_code(Some(1));
        s.lock().unwrap().fg = Some(own_app());
        let snap = ticks(&mut e, &c, 5);
        assert!(snap.timer.counting);
        assert_eq!(snap.timer.elapsed_ms, 5000);
        assert_eq!(snap.foreground.unwrap().app_key, "Code.exe");
        front(&s, "steam.exe", "Steam");
        let waiting = ticks(&mut e, &c, 1);
        s.lock().unwrap().fg = Some(own_app());
        let snap = ticks(&mut e, &c, 5);
        assert!(!snap.timer.counting);
        assert_eq!(snap.timer.elapsed_ms, waiting.timer.elapsed_ms);
    }

    // Beyond the brief: pins the rules on the passive tracker and `recent_apps`.
    #[test]
    fn own_window_is_tracked_but_not_offered() {
        let (mut e, c, s) = running_with_code(Some(1));
        s.lock().unwrap().fg = Some(own_app());
        ticks(&mut e, &c, 2);
        let own_spans = "SELECT COUNT(*) FROM window_spans WHERE app_key = 'studytracker.exe'";
        assert_eq!(count(&e, own_spans), 1);
        let keys: Vec<String> = e
            .recent_apps(10)
            .unwrap()
            .into_iter()
            .map(|a| a.app_key)
            .collect();
        assert_eq!(keys, ["Code.exe"]);
    }

    #[test]
    fn no_app_in_front_waits() {
        let (mut e, c, s) = running_with_code(Some(1));
        ticks(&mut e, &c, 2);
        s.lock().unwrap().fg = None;
        let snap = ticks(&mut e, &c, 1);
        assert!(snap.timer.running && !snap.timer.counting);
        assert!(snap.foreground.is_none());
    }

    /// 100 active ticks, then idle grows 1000 per tick; the snapshot of the tick idle begins.
    fn snapshot_when_idle_begins(target: Option<i64>) -> Snapshot {
        let (mut e, c, s) = running_with_code(target);
        ticks(&mut e, &c, 100);
        (1..=300)
            .find_map(|i| {
                c.advance(1000);
                s.lock().unwrap().idle_ms = Some(i * 1000);
                let snap = e.tick().unwrap();
                (snap.away == Some(AwayReason::Idle)).then_some(snap)
            })
            .unwrap()
    }

    #[test]
    fn idle_takes_focus_time_back_but_not_free_time() {
        let focus = snapshot_when_idle_begins(Some(1)).timer.elapsed_ms;
        assert!((99_000..=101_000).contains(&focus), "{focus}");
        assert_eq!(snapshot_when_idle_begins(None).timer.elapsed_ms, 400_000);
    }

    #[test]
    fn lock_stops_a_focus_at_once() {
        let (mut e, c, s) = running_with_code(Some(1));
        ticks(&mut e, &c, 3);
        s.lock().unwrap().locked = Some(true);
        let locked = ticks(&mut e, &c, 1);
        assert!(!locked.timer.counting);
        assert_eq!(locked.away, Some(AwayReason::Locked));
        assert_eq!(locked.timer.elapsed_ms, 4000);
        assert_eq!(
            ticks(&mut e, &c, 10).timer.elapsed_ms,
            locked.timer.elapsed_ms
        );
    }

    #[test]
    fn selecting_moves_the_running_state_and_saves_the_old_session() {
        let (mut e, c, _s) = running_with_code(None);
        ticks(&mut e, &c, 2);
        let snap = e.select(Some(1), false).unwrap();
        assert_eq!(snap.timer.kind, TimerKind::Focus);
        assert!(snap.timer.running);
        assert_eq!(
            count(
                &e,
                "SELECT COUNT(*) FROM timer_sessions WHERE kind = 'free' AND end_ms IS NOT NULL"
            ),
            1
        );
        ticks(&mut e, &c, 2);
        e.pause().unwrap();
        let snap = e.select(None, false).unwrap();
        assert_eq!(snap.timer.kind, TimerKind::Free);
        assert!(!snap.timer.running);
        assert_eq!(snap.timer.elapsed_ms, 0);
        // A paused selection waits at the focus's own total.
        let snap = e.select(Some(1), false).unwrap();
        assert!(!snap.timer.running);
        assert_eq!(snap.timer.elapsed_ms, 2000);
        e.select(None, false).unwrap();
        let snap = e.select(Some(1), true).unwrap();
        assert!(snap.timer.running);
        assert_eq!(snap.timer.elapsed_ms, 2000);

        let before = e.snapshot().timer;
        assert!(e.select(Some(99), true).is_err());
        assert_eq!(e.snapshot().timer, before);
        assert_eq!(count(&e, OPEN_SESSIONS), 1);
    }

    #[test]
    fn day_total_restarts_at_midnight_even_when_paused() {
        let (mut e, c, s) = engine();
        let midnight = e.db().local_day(c.now_ms()).unwrap().end_ms;
        c.set(midnight - 7000);
        front(&s, "Code.exe", "Visual Studio Code");
        ticks(&mut e, &c, 1);
        e.select(Some(1), true).unwrap();
        ticks(&mut e, &c, 5);
        assert_eq!(e.pause().unwrap().timer.elapsed_ms, 5000);
        let snap = ticks(&mut e, &c, 1);
        assert_eq!(snap.timer.elapsed_ms, 0);
        assert_eq!(snap.timer.focus.map(|f| f.id), Some(1));
    }

    #[test]
    fn editing_the_active_focus_applies_at_once() {
        let (mut e, c, s) = engine();
        // focus_apps.app_key references apps, so the tracker must have seen Figma.
        front(&s, "Figma.exe", "Figma");
        ticks(&mut e, &c, 1);
        front(&s, "Code.exe", "Visual Studio Code");
        ticks(&mut e, &c, 1);
        e.select(Some(1), true).unwrap();
        assert!(ticks(&mut e, &c, 2).timer.counting);
        let input = FocusInput {
            name: None,
            mode: FocusMode::Allow,
            goal_ms: Some(3_600_000),
            apps: vec!["Figma.exe".into()],
            categories: vec![],
        };
        assert_eq!(e.save_focus(Some(1), &input).unwrap(), 1);
        let snap = ticks(&mut e, &c, 1);
        assert!(!snap.timer.counting);
        assert_eq!(snap.timer.focus.unwrap().goal_ms, Some(3_600_000));
    }

    // Beyond the brief: a session carries the name the focus had when the session began.
    #[test]
    fn renaming_the_selected_focus_names_its_next_session() {
        let (mut e, _c, _s) = engine();
        let id = e.save_focus(None, &named("Ders")).unwrap();
        e.select(Some(id), false).unwrap();
        e.save_focus(Some(id), &named("Okul")).unwrap();
        e.start().unwrap();
        e.save_focus(Some(id), &named("Tez")).unwrap();
        let name: String = e
            .db()
            .conn()
            .query_row("SELECT focus_name FROM timer_sessions", [], |r| r.get(0))
            .unwrap();
        assert_eq!(name, "Okul");
        assert_eq!(
            e.snapshot().timer.focus.unwrap().name.as_deref(),
            Some("Tez")
        );
    }

    #[test]
    fn deleting_the_active_focus_returns_to_free() {
        let (mut e, c, _s) = running_with_code(Some(1));
        ticks(&mut e, &c, 3);
        let other = e.save_focus(None, &named("Ders")).unwrap();
        let snap = e.delete_focus(other).unwrap();
        assert_eq!(snap.timer.kind, TimerKind::Focus);
        assert!(snap.timer.running);
        assert!(e.select(Some(other), true).is_err());

        let snap = e.delete_focus(1).unwrap();
        assert_eq!(snap.timer.kind, TimerKind::Free);
        assert!(!snap.timer.running);
        assert_eq!(snap.timer.elapsed_ms, 0);
        assert_eq!(count(&e, OPEN_SESSIONS), 0);
        assert_eq!(
            count(&e, "SELECT SUM(end_ms - start_ms) FROM timer_slices"),
            3000
        );
    }

    #[test]
    fn reset_is_ignored_in_a_focus_and_finish_returns_to_free() {
        let (mut e, c, _s) = running_with_code(Some(1));
        let before = ticks(&mut e, &c, 3);
        let snap = e.reset().unwrap();
        assert_eq!(snap.timer.kind, TimerKind::Focus);
        assert_eq!(snap.timer.elapsed_ms, before.timer.elapsed_ms);
        assert!(snap.timer.running);
        let snap = e.finish_focus().unwrap();
        assert_eq!(snap.timer.kind, TimerKind::Free);
        assert!(!snap.timer.running);
        assert_eq!(snap.timer.elapsed_ms, 0);
        assert_eq!(count(&e, OPEN_SESSIONS), 0);
        e.start().unwrap();
        assert!(e.finish_focus().unwrap().timer.running);
    }

    #[test]
    fn focus_cannot_start_without_tracking_support() {
        let (mut e, _c, s) = engine();
        s.lock().unwrap().supported = false;
        assert!(e.select(Some(1), true).is_err());
        assert_eq!(e.snapshot().timer.kind, TimerKind::Free);
    }
}
