//! Engine: one tick samples the platform, feeds tracker and timer, returns a snapshot.
use crate::db::Db;
use crate::platform::Platform;
use crate::time::{Clock, Millis};
use crate::timer::{Timer, recover_dangling_sessions};
use crate::tracker::{AwayReason, Sample, Tracker};
use anyhow::Result;
use rusqlite::params;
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
}

#[derive(Clone, Debug, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TimerView {
    pub kind: TimerKind,
    pub running: bool,
    pub elapsed_ms: Millis,
    pub session_started_ms: Option<Millis>,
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

pub struct Engine {
    db: Db,
    platform: Box<dyn Platform>,
    clock: Arc<dyn Clock>,
    tracker: Tracker,
    timer: Timer,
    attempted_icons: HashSet<String>,
    foreground: Option<AppRef>,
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
            attempted_icons: HashSet::new(),
            foreground: None,
            away: None,
            seq: 0,
        })
    }

    pub fn tick(&mut self) -> Result<Snapshot> {
        let now = self.clock.now_ms();
        if self.platform.tracking_supported() {
            let fg = self.platform.foreground();
            self.foreground = fg.as_ref().map(|f| AppRef {
                app_key: f.app_key.clone(),
                display_name: f.display_name.clone(),
            });
            let sample = Sample {
                now,
                fg: fg.clone(),
                idle_ms: self.platform.idle_ms(),
                locked: self.platform.screen_locked(),
            };
            self.away = self.tracker.step(&self.db, &sample)?.away;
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
        self.timer.tick(&self.db, now, true)?;
        Ok(self.snapshot())
    }

    pub fn start(&mut self) -> Result<Snapshot> {
        self.timer.start(&self.db, self.clock.now_ms(), true)?;
        Ok(self.snapshot())
    }

    pub fn pause(&mut self) -> Result<Snapshot> {
        self.timer.pause(&self.db, self.clock.now_ms())?;
        Ok(self.snapshot())
    }

    pub fn toggle(&mut self) -> Result<Snapshot> {
        if self.timer.is_running() {
            self.pause()
        } else {
            self.start()
        }
    }

    pub fn reset(&mut self) -> Result<Snapshot> {
        self.timer.close(&self.db, self.clock.now_ms())?;
        Ok(self.snapshot())
    }

    pub fn snapshot(&mut self) -> Snapshot {
        self.seq += 1;
        Snapshot {
            timer: TimerView {
                kind: TimerKind::Free,
                running: self.timer.is_running(),
                elapsed_ms: self.timer.elapsed_ms(),
                session_started_ms: self.timer.session_started_ms(),
            },
            foreground: self.foreground.clone(),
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
    use crate::testing::{FakeClock, FakeState, app};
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
}
