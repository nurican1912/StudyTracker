//! Passive tracker: foreground window spans, retroactive idle, screen lock, sleep/clock gaps.
use crate::db::Db;
use crate::platform::ForegroundApp;
use crate::time::Millis;
use anyhow::Result;
use rusqlite::params;

pub const MAX_GAP_MS: Millis = 5_000;

#[derive(Clone, Copy, Debug, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum AwayReason {
    Idle,
    Locked,
}

pub struct Sample {
    pub now: Millis,
    pub fg: Option<ForegroundApp>,
    pub idle_ms: Option<Millis>,
    pub locked: Option<bool>,
}

impl AwayReason {
    fn as_str(self) -> &'static str {
        match self {
            AwayReason::Idle => "idle",
            AwayReason::Locked => "locked",
        }
    }
}

pub struct Step {
    pub away: Option<AwayReason>,
    /// Set only on the tick that opens an idle span: time after it was idle.
    pub cut_from: Option<Millis>,
}

pub struct Tracker {
    idle_threshold_ms: Millis,
    last_tick: Option<Millis>,
    /// Last user input; only moves forward between resume points, so one bogus idle
    /// reading (user-idle's u32 wrap) cannot pull it back and wipe the period.
    last_input: Millis,
    /// Retroactive idle never reaches before this instant (start, wake, clock jump,
    /// end of the last idle span).
    since_floor: Millis,
    /// Lowest window_spans id written since the last resume point.
    floor_id: i64,
    /// (id, app_key, title) of the span being extended.
    open_span: Option<(i64, String, String)>,
    open_idle: Option<(i64, AwayReason)>,
}

impl Tracker {
    pub fn new(idle_threshold_ms: Millis) -> Self {
        Tracker {
            idle_threshold_ms,
            last_tick: None,
            last_input: 0,
            since_floor: 0,
            floor_id: 0,
            open_span: None,
            open_idle: None,
        }
    }

    pub fn step(&mut self, db: &Db, s: &Sample) -> Result<Step> {
        let now = s.now;

        // 1. Gap: sleep or a clock jump ends the open spans at the last tick.
        let resumed = match self.last_tick {
            None => true,
            // shortcut: a backwards clock jump can overlap old spans; revisit if users report double counting
            Some(last) if is_gap(last, now) => {
                self.close_open(db, last)?;
                true
            }
            Some(_) => false,
        };
        if resumed {
            self.since_floor = now;
            self.floor_id = db.conn().query_row(
                "SELECT IFNULL(MAX(id), 0) + 1 FROM window_spans",
                [],
                |r| r.get(0),
            )?;
        }

        // 2. Away?
        if let Some(i) = s.idle_ms {
            let input = now - i;
            self.last_input = if resumed {
                input
            } else {
                input.max(self.last_input)
            };
        } else if resumed {
            self.last_input = now;
        }
        let away = if s.locked == Some(true) {
            Some(AwayReason::Locked)
        } else if s.idle_ms.is_some() && now - self.last_input >= self.idle_threshold_ms {
            Some(AwayReason::Idle)
        } else {
            None
        };

        let mut cut_from = None;
        match away {
            // 3. Away.
            Some(reason) => match self.open_idle {
                None => {
                    let since = self.last_input.max(self.since_floor);
                    let c = db.conn();
                    c.execute(
                        "UPDATE window_spans SET end_ms = ?1
                         WHERE id >= ?2 AND start_ms < ?1 AND end_ms > ?1",
                        params![since, self.floor_id],
                    )?;
                    c.execute(
                        "DELETE FROM window_spans WHERE id >= ?2 AND start_ms >= ?1",
                        params![since, self.floor_id],
                    )?;
                    self.open_span = None;
                    self.open_idle = Some((insert_idle(db, reason, since, now)?, reason));
                    cut_from = Some(since);
                }
                Some((id, open)) => {
                    set_end(db, "idle_spans", id, now)?;
                    if open != reason {
                        self.open_idle = Some((insert_idle(db, reason, now, now)?, reason));
                    }
                }
            },
            // 4. Active.
            None => {
                if let Some((id, _)) = self.open_idle.take() {
                    set_end(db, "idle_spans", id, now)?;
                    self.since_floor = now;
                }
                match (&self.open_span, &s.fg) {
                    (Some((id, key, title)), Some(fg))
                        if *key == fg.app_key && *title == fg.title =>
                    {
                        set_end(db, "window_spans", *id, now)?;
                    }
                    _ => {
                        if let Some((id, ..)) = self.open_span.take() {
                            set_end(db, "window_spans", id, now)?;
                        }
                        if let Some(fg) = &s.fg {
                            let c = db.conn();
                            c.execute(
                                "INSERT INTO apps (app_key, display_name, exe_path, updated_ms)
                                 VALUES (?1, ?2, ?3, ?4)
                                 ON CONFLICT(app_key) DO UPDATE SET display_name = excluded.display_name,
                                   exe_path = excluded.exe_path, updated_ms = excluded.updated_ms",
                                params![fg.app_key, fg.display_name, fg.exe_path, now],
                            )?;
                            c.execute(
                                "INSERT INTO window_spans (start_ms, end_ms, app_key, title)
                                 VALUES (?1, ?1, ?2, ?3)",
                                params![now, fg.app_key, fg.title],
                            )?;
                            let id = c.last_insert_rowid();
                            self.open_span = Some((id, fg.app_key.clone(), fg.title.clone()));
                        }
                    }
                }
            }
        }

        // 5.
        self.last_tick = Some(now);
        Ok(Step { away, cut_from })
    }

    /// Closes the open window and idle spans at `now`, or at the last tick after a gap.
    pub fn finish(&mut self, db: &Db, now: Millis) -> Result<()> {
        let at = match self.last_tick {
            Some(last) if is_gap(last, now) => last,
            _ => now,
        };
        self.close_open(db, at)
    }

    fn close_open(&mut self, db: &Db, at: Millis) -> Result<()> {
        if let Some((id, ..)) = self.open_span.take() {
            set_end(db, "window_spans", id, at)?;
        }
        if let Some((id, _)) = self.open_idle.take() {
            set_end(db, "idle_spans", id, at)?;
        }
        Ok(())
    }
}

/// Sleep or a clock jump: time since `last` is not counted.
fn is_gap(last: Millis, now: Millis) -> bool {
    now - last > MAX_GAP_MS || now < last
}

fn set_end(db: &Db, table: &str, id: i64, end: Millis) -> Result<()> {
    db.conn().execute(
        &format!("UPDATE {table} SET end_ms = ?1 WHERE id = ?2"),
        params![end, id],
    )?;
    Ok(())
}

fn insert_idle(db: &Db, reason: AwayReason, start: Millis, end: Millis) -> Result<i64> {
    db.conn().execute(
        "INSERT INTO idle_spans (start_ms, end_ms, reason) VALUES (?1, ?2, ?3)",
        params![start, end, reason.as_str()],
    )?;
    Ok(db.conn().last_insert_rowid())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::app;

    const THRESHOLD: Millis = 300_000;

    type Row = (String, Millis, Millis);

    fn r(key: &str, start: Millis, end: Millis) -> Row {
        (key.to_string(), start, end)
    }

    fn s(now: Millis, fg: Option<ForegroundApp>, idle: Millis) -> Sample {
        Sample {
            now,
            fg,
            idle_ms: Some(idle),
            locked: Some(false),
        }
    }

    fn code(title: &str) -> ForegroundApp {
        app("Code.exe", "Visual Studio Code", title)
    }

    fn rows(db: &Db, sql: &str) -> Vec<Row> {
        let mut st = db.conn().prepare(sql).unwrap();
        st.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
            .unwrap()
            .collect::<rusqlite::Result<_>>()
            .unwrap()
    }

    fn spans(db: &Db) -> Vec<Row> {
        rows(
            db,
            "SELECT app_key, start_ms, end_ms FROM window_spans ORDER BY start_ms, id",
        )
    }

    fn idles(db: &Db) -> Vec<Row> {
        rows(
            db,
            "SELECT reason, start_ms, end_ms FROM idle_spans ORDER BY start_ms, id",
        )
    }

    fn setup() -> (Db, Tracker) {
        (Db::open_in_memory().unwrap(), Tracker::new(THRESHOLD))
    }

    fn tick(tr: &mut Tracker, db: &Db, sample: Sample) -> Option<AwayReason> {
        tr.step(db, &sample).unwrap().away
    }

    /// Code in front, ticks every 1000 from 0 to 600_000, no input after 300_000.
    fn code_then_idle_until_600k(tr: &mut Tracker, db: &Db) -> Option<AwayReason> {
        let mut last = None;
        for t in (0..=600_000).step_by(1000) {
            last = tick(tr, db, s(t, Some(code("a.rs")), (t - 300_000).max(0)));
        }
        last
    }

    #[test]
    fn same_app_and_title_extends_one_span() {
        let (db, mut tr) = setup();
        for t in [0, 1000, 2000] {
            assert_eq!(tick(&mut tr, &db, s(t, Some(code("a.rs")), 0)), None);
        }
        assert_eq!(spans(&db), [r("Code.exe", 0, 2000)]);
    }

    #[test]
    fn title_change_starts_new_span() {
        let (db, mut tr) = setup();
        tick(&mut tr, &db, s(0, Some(code("a.rs")), 0));
        tick(&mut tr, &db, s(1000, Some(code("a.rs")), 0));
        tick(&mut tr, &db, s(2000, Some(code("b.rs")), 0));
        assert_eq!(
            spans(&db),
            [r("Code.exe", 0, 2000), r("Code.exe", 2000, 2000)]
        );
    }

    #[test]
    fn app_switch_closes_previous_span_at_switch_time() {
        let (db, mut tr) = setup();
        for t in [0, 1000, 2000] {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), 0));
        }
        let chrome = app("chrome.exe", "Google Chrome", "Steam Store");
        tick(&mut tr, &db, s(3000, Some(chrome), 0));
        assert_eq!(
            spans(&db),
            [r("Code.exe", 0, 3000), r("chrome.exe", 3000, 3000)]
        );
    }

    #[test]
    fn idle_is_removed_back_to_last_input() {
        let (db, mut tr) = setup();
        assert_eq!(
            code_then_idle_until_600k(&mut tr, &db),
            Some(AwayReason::Idle)
        );
        assert_eq!(spans(&db), [r("Code.exe", 0, 300_000)]);
        assert_eq!(idles(&db), [r("idle", 300_000, 600_000)]);
    }

    #[test]
    fn cut_from_is_reported_once_when_idle_opens() {
        let (db, mut tr) = setup();
        let cuts: Vec<Millis> = (0..=600_000)
            .step_by(1000)
            .filter_map(|t| {
                let sample = s(t, Some(code("a.rs")), (t - 300_000).max(0));
                tr.step(&db, &sample).unwrap().cut_from
            })
            .collect();
        assert_eq!(cuts, [300_000]);

        let (db, mut tr) = setup();
        for t in (0..=10_000).step_by(1000) {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), 0));
        }
        let locked = Sample {
            now: 11_000,
            fg: Some(code("a.rs")),
            idle_ms: Some(1_000),
            locked: Some(true),
        };
        assert_eq!(tr.step(&db, &locked).unwrap().cut_from, Some(10_000));
    }

    #[test]
    fn input_after_idle_closes_idle_and_resumes() {
        let (db, mut tr) = setup();
        code_then_idle_until_600k(&mut tr, &db);
        assert_eq!(tick(&mut tr, &db, s(601_000, Some(code("a.rs")), 0)), None);
        assert_eq!(idles(&db), [r("idle", 300_000, 601_000)]);
        assert_eq!(
            spans(&db),
            [r("Code.exe", 0, 300_000), r("Code.exe", 601_000, 601_000)]
        );
    }

    #[test]
    fn window_opened_during_idle_window_is_removed() {
        let (db, mut tr) = setup();
        for t in (0..200_000).step_by(1000) {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), (t - 100_000).max(0)));
        }
        let teams = app("Teams.exe", "Microsoft Teams", "Chat");
        for t in (200_000..=400_000).step_by(1000) {
            tick(&mut tr, &db, s(t, Some(teams.clone()), t - 100_000));
        }
        assert_eq!(spans(&db), [r("Code.exe", 0, 100_000)]);
        assert_eq!(idles(&db), [r("idle", 100_000, 400_000)]);
    }

    #[test]
    fn lock_stops_tracking_immediately() {
        let (db, mut tr) = setup();
        for t in (0..=10_000).step_by(1000) {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), 0));
        }
        let locked = Sample {
            now: 11_000,
            fg: Some(code("a.rs")),
            idle_ms: Some(1_000),
            locked: Some(true),
        };
        assert_eq!(tick(&mut tr, &db, locked), Some(AwayReason::Locked));
        assert_eq!(spans(&db), [r("Code.exe", 0, 10_000)]);
        assert_eq!(idles(&db), [r("locked", 10_000, 11_000)]);
    }

    #[test]
    fn sleep_gap_is_not_counted() {
        let (db, mut tr) = setup();
        for t in (0..=5000).step_by(1000) {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), 0));
        }
        tick(&mut tr, &db, s(3_605_000, Some(code("a.rs")), 0));
        assert_eq!(
            spans(&db),
            [r("Code.exe", 0, 5000), r("Code.exe", 3_605_000, 3_605_000)]
        );
    }

    #[test]
    fn clock_going_backwards_starts_fresh_without_negative_spans() {
        let (db, mut tr) = setup();
        for t in [10_000, 11_000, 5_000] {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), 0));
        }
        let all = spans(&db);
        assert_eq!(
            all,
            [r("Code.exe", 5_000, 5_000), r("Code.exe", 10_000, 11_000)]
        );
        assert!(
            all.iter()
                .chain(idles(&db).iter())
                .all(|(_, start, end)| end >= start)
        );
    }

    #[test]
    fn no_foreground_window_closes_span() {
        let (db, mut tr) = setup();
        for t in [0, 1000, 2000] {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), 0));
        }
        tick(&mut tr, &db, s(3000, None, 0));
        tick(&mut tr, &db, s(4000, None, 0));
        tick(&mut tr, &db, s(5000, Some(code("a.rs")), 0));
        assert_eq!(
            spans(&db),
            [r("Code.exe", 0, 3000), r("Code.exe", 5000, 5000)]
        );
    }

    #[test]
    fn idle_reported_at_startup_is_clamped_to_first_tick() {
        let (db, mut tr) = setup();
        assert_eq!(
            tick(&mut tr, &db, s(1_000_000, Some(code("a.rs")), 3_600_000)),
            Some(AwayReason::Idle)
        );
        assert!(spans(&db).is_empty());
        assert_eq!(idles(&db), [r("idle", 1_000_000, 1_000_000)]);
    }

    #[test]
    fn idle_after_wake_does_not_reach_before_resume() {
        let (db, mut tr) = setup();
        for t in (0..=5000).step_by(1000) {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), 0));
        }
        tick(&mut tr, &db, s(3_605_000, Some(code("a.rs")), 3_600_000));
        assert_eq!(spans(&db), [r("Code.exe", 0, 5000)]);
        assert_eq!(idles(&db), [r("idle", 3_605_000, 3_605_000)]);
    }

    #[test]
    fn unicode_titles_round_trip() {
        let (db, mut tr) = setup();
        let title = "Ödev — ğüşıöç 📚";
        tick(&mut tr, &db, s(0, Some(code(title)), 0));
        let got: String = db
            .conn()
            .query_row("SELECT title FROM window_spans", [], |r| r.get(0))
            .unwrap();
        assert_eq!(got, title);
    }

    #[test]
    fn apps_row_keeps_display_name() {
        let (db, mut tr) = setup();
        tick(&mut tr, &db, s(0, Some(code("a.rs")), 0));
        let row: (String, String) = db
            .conn()
            .query_row("SELECT app_key, display_name FROM apps", [], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
            .unwrap();
        assert_eq!(
            row,
            ("Code.exe".to_string(), "Visual Studio Code".to_string())
        );
    }

    #[test]
    fn finish_closes_open_span_at_now() {
        let (db, mut tr) = setup();
        tick(&mut tr, &db, s(0, Some(code("a.rs")), 0));
        tick(&mut tr, &db, s(1000, Some(code("a.rs")), 0));
        tr.finish(&db, 1500).unwrap();
        assert_eq!(spans(&db), [r("Code.exe", 0, 1500)]);
    }

    #[test]
    fn finish_after_gap_closes_at_last_tick() {
        let (db, mut tr) = setup();
        tick(&mut tr, &db, s(0, Some(code("a.rs")), 0));
        tick(&mut tr, &db, s(1000, Some(code("a.rs")), 0));
        tr.finish(&db, 3_601_000).unwrap();
        assert_eq!(spans(&db), [r("Code.exe", 0, 1000)]);
    }

    #[test]
    fn finish_with_clock_behind_last_tick_never_ends_before_start() {
        let (db, mut tr) = setup();
        tick(&mut tr, &db, s(10_000, Some(code("a.rs")), 0));
        tick(&mut tr, &db, s(11_000, Some(code("a.rs")), 0));
        tr.finish(&db, 5_000).unwrap();
        assert_eq!(spans(&db), [r("Code.exe", 10_000, 11_000)]);
    }

    #[test]
    fn bogus_huge_idle_reading_mid_session_changes_nothing() {
        let (db, mut tr) = setup();
        for t in (0..=10_000).step_by(1000) {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), 500));
        }
        // user-idle reports u32::MAX ms when input lands between its two OS calls.
        assert_eq!(
            tick(&mut tr, &db, s(11_000, Some(code("a.rs")), 4_294_967_295)),
            None
        );
        assert_eq!(spans(&db), [r("Code.exe", 0, 11_000)]);
        assert!(idles(&db).is_empty());
    }

    #[test]
    fn idle_after_backwards_jump_keeps_spans_from_before_the_jump() {
        let (db, mut tr) = setup();
        for t in (10_000..=20_000).step_by(1000) {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), 0));
        }
        // The clock jumps back to 5_000, then no input until idle reaches the threshold.
        for t in (5_000..=305_000).step_by(1000) {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), t - 5_000));
        }
        assert_eq!(spans(&db), [r("Code.exe", 10_000, 20_000)]);
        assert_eq!(idles(&db), [r("idle", 5_000, 305_000)]);
    }

    #[test]
    fn idle_after_input_less_unlock_starts_where_the_lock_ended() {
        let (db, mut tr) = setup();
        for t in (0..=10_000).step_by(1000) {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), 0));
        }
        // Locked until 20_000, then unlocked without input (e.g. Windows Hello).
        for t in (11_000..=310_000).step_by(1000) {
            let sample = Sample {
                now: t,
                fg: Some(code("a.rs")),
                idle_ms: Some(t - 10_000),
                locked: Some(t <= 20_000),
            };
            tick(&mut tr, &db, sample);
        }
        assert_eq!(
            idles(&db),
            [r("locked", 10_000, 21_000), r("idle", 21_000, 310_000)]
        );
        assert_eq!(spans(&db), [r("Code.exe", 0, 10_000)]);
    }

    // Beyond the brief: lock the controller rulings on reason change, finish and icon.
    #[test]
    fn reason_change_splits_idle_span_and_finish_closes_it() {
        let (db, mut tr) = setup();
        for t in (0..=10_000).step_by(1000) {
            tick(&mut tr, &db, s(t, Some(code("a.rs")), 0));
        }
        // Idle grows with the clock; the lock ends once idle reaches the threshold.
        for t in (11_000..310_000).step_by(1000) {
            let locked = Sample {
                now: t,
                fg: None,
                idle_ms: Some(t - 10_000),
                locked: Some(true),
            };
            assert_eq!(tick(&mut tr, &db, locked), Some(AwayReason::Locked));
        }
        assert_eq!(
            tick(&mut tr, &db, s(310_000, None, THRESHOLD)),
            Some(AwayReason::Idle)
        );
        tr.finish(&db, 310_500).unwrap();
        assert_eq!(
            idles(&db),
            [r("locked", 10_000, 310_000), r("idle", 310_000, 310_500)]
        );
        assert_eq!(spans(&db), [r("Code.exe", 0, 10_000)]);
    }

    #[test]
    fn apps_upsert_keeps_icon() {
        let (db, mut tr) = setup();
        db.conn()
            .execute(
                "INSERT INTO apps (app_key, display_name, icon, updated_ms) VALUES ('Code.exe', 'Old', 'data:x', 0)",
                [],
            )
            .unwrap();
        tick(&mut tr, &db, s(0, Some(code("a.rs")), 0));
        let row: (String, Option<String>) = db
            .conn()
            .query_row("SELECT display_name, icon FROM apps", [], |r| {
                Ok((r.get(0)?, r.get(1)?))
            })
            .unwrap();
        assert_eq!(
            row,
            ("Visual Studio Code".to_string(), Some("data:x".to_string()))
        );
    }
}
