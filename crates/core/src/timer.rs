//! Free timer: a wall-clock stopwatch persisted as sessions and slices.
use crate::db::Db;
use crate::time::Millis;
use crate::tracker::MAX_GAP_MS;
use anyhow::Result;
use rusqlite::params;

const END_OF_LAST_SLICE: &str = "COALESCE((SELECT MAX(end_ms) FROM timer_slices WHERE session_id = timer_sessions.id), start_ms)";

#[derive(Default)]
pub struct FreeTimer {
    /// (id, start_ms) of the session; kept while paused, forgotten on reset.
    session: Option<(i64, Millis)>,
    /// (id, start_ms) of the open slice; `Some` exactly while running.
    slice: Option<(i64, Millis)>,
    last_tick: Millis,
    /// Total length of the closed slices.
    closed_ms: Millis,
}

impl FreeTimer {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn start(&mut self, db: &Db, now: Millis) -> Result<()> {
        if self.is_running() {
            return Ok(());
        }
        let session_id = match self.session {
            Some((id, _)) => id,
            None => {
                db.conn().execute(
                    "INSERT INTO timer_sessions (kind, start_ms, end_ms) VALUES ('free', ?1, NULL)",
                    params![now],
                )?;
                let id = db.conn().last_insert_rowid();
                self.session = Some((id, now));
                id
            }
        };
        self.open_slice(db, session_id, now)
    }

    pub fn pause(&mut self, db: &Db, now: Millis) -> Result<()> {
        if !self.is_running() {
            return Ok(());
        }
        // Tick first so waking from sleep and pausing does not count the sleep.
        self.tick(db, now)?;
        self.close_slice();
        Ok(())
    }

    pub fn reset(&mut self, db: &Db, now: Millis) -> Result<()> {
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

    pub fn tick(&mut self, db: &Db, now: Millis) -> Result<()> {
        let (Some((slice_id, _)), Some((session_id, _))) = (self.slice, self.session) else {
            return Ok(());
        };
        if now < self.last_tick || now - self.last_tick > MAX_GAP_MS {
            // Sleep or clock jump: the slice stays ended at the last tick.
            self.close_slice();
            return self.open_slice(db, session_id, now);
        }
        db.conn().execute(
            "UPDATE timer_slices SET end_ms = ?1 WHERE id = ?2",
            params![now, slice_id],
        )?;
        self.last_tick = now;
        Ok(())
    }

    pub fn is_running(&self) -> bool {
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

    #[test]
    fn counts_wall_time_while_running() {
        let db = Db::open_in_memory().unwrap();
        let mut t = FreeTimer::new();
        t.start(&db, 0).unwrap();
        for s in 1..=5 {
            t.tick(&db, s * 1000).unwrap();
        }
        assert_eq!(t.elapsed_ms(), 5000);
        assert!(t.is_running());
    }

    #[test]
    fn pause_stops_counting_and_start_continues_same_session() {
        let db = Db::open_in_memory().unwrap();
        let mut t = FreeTimer::new();
        t.start(&db, 0).unwrap();
        t.tick(&db, 3000).unwrap();
        t.pause(&db, 3000).unwrap();
        t.tick(&db, 10_000).unwrap();
        t.start(&db, 10_000).unwrap();
        t.tick(&db, 12_000).unwrap();
        assert_eq!(t.elapsed_ms(), 5000);
        assert_eq!(sessions(&db).len(), 1);
        assert_eq!(slices(&db), vec![(0, 3000), (10_000, 12_000)]);
    }

    #[test]
    fn reset_saves_session_and_zeroes() {
        let db = Db::open_in_memory().unwrap();
        let mut t = FreeTimer::new();
        t.start(&db, 0).unwrap();
        t.tick(&db, 4000).unwrap();
        t.reset(&db, 4000).unwrap();
        assert_eq!(t.elapsed_ms(), 0);
        assert!(!t.is_running());
        assert_eq!(t.session_started_ms(), None);
        assert_eq!(sessions(&db), vec![(0, Some(4000))]);
        assert_eq!(slices(&db).iter().map(|(a, b)| b - a).sum::<Millis>(), 4000);
    }

    #[test]
    fn sleep_gap_is_skipped_but_timer_keeps_running() {
        let db = Db::open_in_memory().unwrap();
        let mut t = FreeTimer::new();
        t.start(&db, 0).unwrap();
        t.tick(&db, 1000).unwrap();
        t.tick(&db, 2000).unwrap();
        t.tick(&db, 3_602_000).unwrap();
        assert_eq!(t.elapsed_ms(), 2000);
        assert!(t.is_running());
        t.tick(&db, 3_603_000).unwrap();
        assert_eq!(t.elapsed_ms(), 3000);
    }

    #[test]
    fn backwards_clock_is_treated_as_gap() {
        let db = Db::open_in_memory().unwrap();
        let mut t = FreeTimer::new();
        t.start(&db, 10_000).unwrap();
        t.tick(&db, 11_000).unwrap();
        t.tick(&db, 9_000).unwrap();
        assert_eq!(t.elapsed_ms(), 1000);
        t.tick(&db, 10_000).unwrap();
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
}
