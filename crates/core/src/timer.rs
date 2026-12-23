//! Timer: Serbest (wall clock) or a focus (counts only while told to), persisted as
//! sessions and slices; a focus also sums its counted time per local day.
use crate::db::Db;
use crate::time::Millis;
use crate::tracker::MAX_GAP_MS;
use anyhow::Result;
use rusqlite::params;

const END_OF_LAST_SLICE: &str = "COALESCE((SELECT MAX(end_ms) FROM timer_slices WHERE session_id = timer_sessions.id), start_ms)";

#[derive(Default)]
pub struct Timer {
    /// (id, name) of the focus; `None` for Serbest.
    focus: Option<(i64, Option<String>)>,
    /// (id, start_ms) of the session; kept while paused, forgotten on close.
    session: Option<(i64, Millis)>,
    running: bool,
    /// (id, start_ms) of the open slice; `Some` exactly while counting.
    slice: Option<(i64, Millis)>,
    last_tick: Millis,
    /// Total length of the closed slices.
    closed_ms: Millis,
}

impl Timer {
    pub fn free() -> Self {
        Self::default()
    }

    pub fn focus(id: i64, name: Option<String>) -> Self {
        Self {
            focus: Some((id, name)),
            ..Self::default()
        }
    }

    pub fn focus_id(&self) -> Option<i64> {
        self.focus.as_ref().map(|(id, _)| *id)
    }

    pub fn start(&mut self, db: &Db, now: Millis, counting: bool) -> Result<()> {
        if self.running {
            return Ok(());
        }
        if self.session.is_none() {
            let (kind, id, name) = match &self.focus {
                Some((id, name)) => ("focus", Some(*id), name.as_deref()),
                None => ("free", None, None),
            };
            db.conn().execute(
                "INSERT INTO timer_sessions (kind, start_ms, end_ms, focus_id, focus_name)
                 VALUES (?1, ?2, NULL, ?3, ?4)",
                params![kind, now, id, name],
            )?;
            self.session = Some((db.conn().last_insert_rowid(), now));
        }
        self.running = true;
        self.last_tick = now;
        self.tick(db, now, counting)
    }

    pub fn pause(&mut self, db: &Db, now: Millis) -> Result<()> {
        // Tick first so waking from sleep and pausing does not count the sleep.
        self.tick(db, now, false)?;
        self.running = false;
        Ok(())
    }

    pub fn close(&mut self, db: &Db, now: Millis) -> Result<()> {
        self.pause(db, now)?;
        if let Some((id, _)) = self.session.take() {
            // Same end value crash recovery would pick; never counts a sleep.
            db.conn().execute(
                &format!("UPDATE timer_sessions SET end_ms = {END_OF_LAST_SLICE} WHERE id = ?1"),
                params![id],
            )?;
        }
        self.closed_ms = 0;
        Ok(())
    }

    /// The time since the last tick belongs to the state it started in.
    pub fn tick(&mut self, db: &Db, now: Millis, counting: bool) -> Result<()> {
        let Some((session_id, _)) = self.session.filter(|_| self.running) else {
            return Ok(());
        };
        if let Some((slice_id, _)) = self.slice {
            if now < self.last_tick || now - self.last_tick > MAX_GAP_MS {
                // Sleep or clock jump: the slice stays ended at the last tick.
                self.close_slice();
            } else {
                let tx = db.conn().unchecked_transaction()?;
                tx.execute(
                    "UPDATE timer_slices SET end_ms = ?1 WHERE id = ?2",
                    params![now, slice_id],
                )?;
                if let Some(id) = self.focus_id() {
                    add_counted(db, id, self.last_tick, now, 1)?;
                }
                tx.commit()?;
                self.last_tick = now;
                if !counting {
                    self.close_slice();
                }
            }
        }
        self.last_tick = now;
        if counting && self.slice.is_none() {
            self.open_slice(db, session_id, now)?;
        }
        Ok(())
    }

    /// Gives back the current session's time after `since` (idle found afterwards).
    pub fn cut(&mut self, db: &Db, since: Millis) -> Result<()> {
        let Some((session_id, _)) = self.session else {
            return Ok(());
        };
        // An open slice the cut reaches is ended; the next counting tick opens a new one.
        let ends_open_slice = self.slice.is_some() && self.last_tick >= since;
        let tx = db.conn().unchecked_transaction()?;
        let removed = tx
            .prepare(
                "SELECT MAX(start_ms, ?2), end_ms FROM timer_slices
                 WHERE session_id = ?1 AND end_ms > ?2",
            )?
            .query_map(params![session_id, since], |r| {
                Ok((r.get::<_, Millis>(0)?, r.get::<_, Millis>(1)?))
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        if let Some(id) = self.focus_id() {
            for &(a, b) in &removed {
                add_counted(db, id, a, b, -1)?;
            }
        }
        tx.execute(
            "UPDATE timer_slices SET end_ms = ?2 WHERE session_id = ?1 AND start_ms < ?2 AND end_ms > ?2",
            params![session_id, since],
        )?;
        tx.execute(
            "DELETE FROM timer_slices WHERE session_id = ?1 AND start_ms >= ?2",
            params![session_id, since],
        )?;
        tx.commit()?;
        if ends_open_slice {
            self.close_slice();
        }
        self.closed_ms -= removed.iter().map(|(a, b)| b - a).sum::<Millis>();
        Ok(())
    }

    pub fn is_running(&self) -> bool {
        self.running
    }

    pub fn is_counting(&self) -> bool {
        self.slice.is_some()
    }

    pub fn elapsed_ms(&self) -> Millis {
        self.closed_ms + self.slice.map_or(0, |(_, s)| self.last_tick - s)
    }

    pub fn session_started_ms(&self) -> Option<Millis> {
        self.session.map(|(_, start)| start)
    }

    fn open_slice(&mut self, db: &Db, session_id: i64, now: Millis) -> Result<()> {
        db.conn().execute(
            "INSERT INTO timer_slices (session_id, start_ms, end_ms) VALUES (?1, ?2, ?2)",
            params![session_id, now],
        )?;
        self.slice = Some((db.conn().last_insert_rowid(), now));
        self.last_tick = now;
        Ok(())
    }

    fn close_slice(&mut self) {
        if let Some((_, s)) = self.slice.take() {
            self.closed_ms += self.last_tick - s;
        }
    }
}

/// Adds `sign * [a, b)` to the focus's counted time, split at local midnight.
fn add_counted(db: &Db, focus_id: i64, mut a: Millis, b: Millis, sign: Millis) -> Result<()> {
    while a < b {
        let day = db.local_day(a)?;
        let end = day.end_ms.min(b);
        db.conn().execute(
            "INSERT INTO focus_days (focus_id, day, counted_ms) VALUES (?1, ?2, ?3)
             ON CONFLICT (focus_id, day) DO UPDATE SET counted_ms = counted_ms + excluded.counted_ms",
            params![focus_id, day.key, sign * (end - a)],
        )?;
        a = end;
    }
    Ok(())
}

/// Closes sessions a crash left open, at the end of their last slice.
pub fn recover_dangling_sessions(db: &Db) -> Result<()> {
    db.conn().execute(
        &format!("UPDATE timer_sessions SET end_ms = {END_OF_LAST_SLICE} WHERE end_ms IS NULL"),
        [],
    )?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::focus::focus_day_ms;

    fn sessions(db: &Db) -> Vec<(Millis, Option<Millis>)> {
        let mut st = db
            .conn()
            .prepare("SELECT start_ms, end_ms FROM timer_sessions ORDER BY id")
            .unwrap();
        st.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap()
            .map(|x| x.unwrap())
            .collect()
    }

    fn slices(db: &Db) -> Vec<(Millis, Millis)> {
        let mut st = db
            .conn()
            .prepare("SELECT start_ms, end_ms FROM timer_slices ORDER BY id")
            .unwrap();
        st.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))
            .unwrap()
            .map(|x| x.unwrap())
            .collect()
    }

    /// A whole UTC hour, so no local midnight falls inside a test's minute.
    const T: Millis = 1_800_000_000_000;

    fn day_ms(db: &Db, focus: i64, at: Millis) -> Millis {
        focus_day_ms(db, focus, &db.local_day(at).unwrap().key).unwrap()
    }

    /// Focus 1 from T: counting to T+2000, waiting T+3000..=T+6000, counting T+7000..=T+9000.
    fn count_wait_count(db: &Db) -> Timer {
        let mut t = Timer::focus(1, None);
        t.start(db, T, true).unwrap();
        for s in 1..=9 {
            t.tick(db, T + s * 1000, !(3..=6).contains(&s)).unwrap();
        }
        t
    }

    #[test]
    fn counts_wall_time_while_running() {
        let db = Db::open_in_memory().unwrap();
        let mut t = Timer::free();
        t.start(&db, 0, true).unwrap();
        for s in 1..=5 {
            t.tick(&db, s * 1000, true).unwrap();
        }
        assert_eq!(t.elapsed_ms(), 5000);
        assert!(t.is_running());
    }

    #[test]
    fn pause_stops_counting_and_start_continues_same_session() {
        let db = Db::open_in_memory().unwrap();
        let mut t = Timer::free();
        t.start(&db, 0, true).unwrap();
        t.tick(&db, 3000, true).unwrap();
        t.pause(&db, 3000).unwrap();
        t.tick(&db, 10_000, true).unwrap();
        t.start(&db, 10_000, true).unwrap();
        t.tick(&db, 12_000, true).unwrap();
        assert_eq!(t.elapsed_ms(), 5000);
        assert_eq!(sessions(&db).len(), 1);
        assert_eq!(slices(&db), vec![(0, 3000), (10_000, 12_000)]);
    }

    #[test]
    fn close_saves_session_and_zeroes() {
        let db = Db::open_in_memory().unwrap();
        let mut t = Timer::free();
        t.start(&db, 0, true).unwrap();
        t.tick(&db, 4000, true).unwrap();
        t.close(&db, 4000).unwrap();
        assert_eq!(t.elapsed_ms(), 0);
        assert!(!t.is_running());
        assert_eq!(t.session_started_ms(), None);
        assert_eq!(sessions(&db), vec![(0, Some(4000))]);
        assert_eq!(slices(&db).iter().map(|(a, b)| b - a).sum::<Millis>(), 4000);
    }

    #[test]
    fn sleep_gap_is_skipped_but_timer_keeps_running() {
        let db = Db::open_in_memory().unwrap();
        let mut t = Timer::free();
        t.start(&db, 0, true).unwrap();
        t.tick(&db, 1000, true).unwrap();
        t.tick(&db, 2000, true).unwrap();
        t.tick(&db, 3_602_000, true).unwrap();
        assert_eq!(t.elapsed_ms(), 2000);
        assert!(t.is_running());
        t.tick(&db, 3_603_000, true).unwrap();
        assert_eq!(t.elapsed_ms(), 3000);
    }

    #[test]
    fn backwards_clock_is_treated_as_gap() {
        let db = Db::open_in_memory().unwrap();
        let mut t = Timer::free();
        t.start(&db, 10_000, true).unwrap();
        t.tick(&db, 11_000, true).unwrap();
        t.tick(&db, 9_000, true).unwrap();
        assert_eq!(t.elapsed_ms(), 1000);
        t.tick(&db, 10_000, true).unwrap();
        assert_eq!(t.elapsed_ms(), 2000);
    }

    #[test]
    fn dangling_session_is_closed_on_recovery() {
        let db = Db::open_in_memory().unwrap();
        db.conn()
            .execute_batch(
                "INSERT INTO timer_sessions (id, kind, start_ms, end_ms) VALUES (1, 'free', 0, NULL);
                 INSERT INTO timer_slices (session_id, start_ms, end_ms) VALUES (1, 0, 7000);",
            )
            .unwrap();
        recover_dangling_sessions(&db).unwrap();
        assert_eq!(sessions(&db), vec![(0, Some(7000))]);
    }

    #[test]
    fn focus_counts_only_while_told_to() {
        let db = Db::open_in_memory().unwrap();
        count_wait_count(&db);
        assert_eq!(slices(&db), vec![(T, T + 3000), (T + 7000, T + 9000)]);
        assert_eq!(day_ms(&db, 1, T), 5000);
        assert_eq!(sessions(&db).len(), 1);
        let row: (String, Option<i64>, Option<String>) = db
            .conn()
            .query_row(
                "SELECT kind, focus_id, focus_name FROM timer_sessions",
                [],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .unwrap();
        assert_eq!(row, ("focus".to_string(), Some(1), None));
    }

    #[test]
    fn started_while_waiting_has_a_session_but_no_time() {
        let db = Db::open_in_memory().unwrap();
        let mut t = Timer::focus(1, None);
        t.start(&db, T, false).unwrap();
        for s in 1..=3 {
            t.tick(&db, T + s * 1000, false).unwrap();
        }
        assert!(t.is_running());
        assert!(!t.is_counting());
        assert!(slices(&db).is_empty());
        assert_eq!(t.session_started_ms(), Some(T));
    }

    #[test]
    fn counting_across_midnight_splits_between_two_days() {
        let db = Db::open_in_memory().unwrap();
        let midnight = db.local_day(T).unwrap().end_ms;
        let mut t = Timer::focus(1, None);
        t.start(&db, midnight - 2000, true).unwrap();
        // The second tick straddles midnight.
        for d in [-500, 500, 1500, 2500, 3000] {
            t.tick(&db, midnight + d, true).unwrap();
        }
        assert_eq!(day_ms(&db, 1, midnight - 1), 2000);
        assert_eq!(day_ms(&db, 1, midnight), 3000);
    }

    #[test]
    fn cut_takes_time_back_from_slices_and_days() {
        let db = Db::open_in_memory().unwrap();
        let mut t = count_wait_count(&db);
        t.tick(&db, T + 10_000, false).unwrap();
        t.cut(&db, T + 2000).unwrap();
        assert_eq!(slices(&db), vec![(T, T + 2000)]);
        assert_eq!(day_ms(&db, 1, T), 2000);
        t.cut(&db, T + 2000).unwrap();
        assert_eq!(slices(&db), vec![(T, T + 2000)]);
        assert_eq!(day_ms(&db, 1, T), 2000);
    }

    #[test]
    fn cut_across_midnight_takes_from_both_days() {
        let db = Db::open_in_memory().unwrap();
        let midnight = db.local_day(T).unwrap().end_ms;
        let mut t = Timer::focus(1, None);
        t.start(&db, midnight - 3000, true).unwrap();
        for s in -2..=1 {
            t.tick(&db, midnight + s * 1000, true).unwrap();
        }
        t.tick(&db, midnight + 2000, false).unwrap();
        t.cut(&db, midnight - 1000).unwrap();
        assert_eq!(day_ms(&db, 1, midnight - 1), 2000);
        assert_eq!(day_ms(&db, 1, midnight), 0);
    }

    #[test]
    fn sleep_gap_is_not_counted_in_a_focus() {
        let db = Db::open_in_memory().unwrap();
        let mut t = Timer::focus(1, None);
        t.start(&db, T, true).unwrap();
        t.tick(&db, T + 1000, true).unwrap();
        t.tick(&db, T + 2000, true).unwrap();
        t.tick(&db, T + 60_000, true).unwrap();
        assert_eq!(day_ms(&db, 1, T), 2000);
        assert_eq!(slices(&db), vec![(T, T + 2000), (T + 60_000, T + 60_000)]);
    }

    // Beyond the brief: a cut reaching into the open slice ends it; the next tick opens a new one.
    #[test]
    fn cut_while_counting_restarts_the_slice() {
        let db = Db::open_in_memory().unwrap();
        let mut t = Timer::focus(1, None);
        t.start(&db, T, true).unwrap();
        for s in 1..=5 {
            t.tick(&db, T + s * 1000, true).unwrap();
        }
        t.cut(&db, T + 2000).unwrap();
        assert_eq!(t.elapsed_ms(), 2000);
        assert_eq!(day_ms(&db, 1, T), 2000);
        t.tick(&db, T + 6000, true).unwrap();
        t.tick(&db, T + 7000, true).unwrap();
        assert_eq!(t.elapsed_ms(), 3000);
        assert_eq!(day_ms(&db, 1, T), 3000);
        assert_eq!(slices(&db), vec![(T, T + 2000), (T + 6000, T + 7000)]);
    }
}
