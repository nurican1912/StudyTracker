use crate::time::Millis;
use anyhow::Result;
use rusqlite::{Connection, OptionalExtension};
use rusqlite_migration::{M, Migrations};
use std::path::Path;

// Append-only once released: schema changes go in new migrations, never here.
const SCHEMA_V1: &str = "
CREATE TABLE apps (app_key TEXT PRIMARY KEY, display_name TEXT NOT NULL, exe_path TEXT, icon TEXT, updated_ms INTEGER NOT NULL);
CREATE TABLE window_spans (id INTEGER PRIMARY KEY, start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL,
  app_key TEXT NOT NULL REFERENCES apps(app_key), title TEXT NOT NULL);
CREATE INDEX window_spans_start ON window_spans(start_ms);
CREATE TABLE idle_spans (id INTEGER PRIMARY KEY, start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('idle','locked')));
CREATE INDEX idle_spans_start ON idle_spans(start_ms);
CREATE TABLE timer_sessions (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, start_ms INTEGER NOT NULL, end_ms INTEGER);
CREATE TABLE timer_slices (id INTEGER PRIMARY KEY, session_id INTEGER NOT NULL REFERENCES timer_sessions(id),
  start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL);
CREATE INDEX timer_slices_session ON timer_slices(session_id);
CREATE TABLE daily_notes (day TEXT PRIMARY KEY, text TEXT NOT NULL, updated_ms INTEGER NOT NULL);
CREATE TABLE app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
";

/// One local calendar day: `key` is `YYYY-MM-DD`, the range is `[start_ms, end_ms)`.
#[derive(Debug, Clone, PartialEq)]
pub struct LocalDay {
    pub key: String,
    pub start_ms: Millis,
    pub end_ms: Millis,
}

pub struct Db {
    conn: Connection,
}

impl Db {
    /// Opens (or creates) the database file; the caller creates the parent directory.
    pub fn open(path: &Path) -> Result<Db> {
        let conn = Connection::open(path)?;
        conn.pragma_update(None, "journal_mode", "WAL")?;
        Self::init(conn)
    }

    pub fn open_in_memory() -> Result<Db> {
        Self::init(Connection::open_in_memory()?)
    }

    fn init(mut conn: Connection) -> Result<Db> {
        conn.pragma_update(None, "foreign_keys", "ON")?;
        conn.pragma_update(None, "synchronous", "NORMAL")?;
        Migrations::new(vec![M::up(SCHEMA_V1), M::up(include_str!("schema_v2.sql"))])
            .to_latest(&mut conn)?;
        Ok(Db { conn })
    }

    /// The local calendar day holding `ms`, as a half-open range of UTC milliseconds.
    pub fn local_day(&self, ms: Millis) -> Result<LocalDay> {
        let (key, start_ms, end_ms): (String, Millis, Millis) = self.conn.query_row(
            "WITH d(day) AS (SELECT date(?1 / 1000, 'unixepoch', 'localtime'))
             SELECT day,
                    CAST(strftime('%s', day, 'utc') AS INTEGER) * 1000,
                    CAST(strftime('%s', day, '+1 day', 'utc') AS INTEGER) * 1000
             FROM d",
            [ms],
            |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
        )?;
        // always move on, so callers stepping day by day cannot loop forever
        Ok(LocalDay {
            key,
            start_ms,
            end_ms: end_ms.max(ms + 1),
        })
    }

    pub fn conn(&self) -> &Connection {
        &self.conn
    }

    pub fn get_setting(&self, key: &str) -> Result<Option<String>> {
        Ok(self
            .conn
            .query_row(
                "SELECT value FROM app_settings WHERE key = ?1",
                [key],
                |r| r.get(0),
            )
            .optional()?)
    }

    pub fn set_setting(&self, key: &str, value: &str) -> Result<()> {
        self.conn.execute(
            "INSERT INTO app_settings (key, value) VALUES (?1, ?2)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            [key, value],
        )?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn migrations_create_all_tables() {
        let db = Db::open_in_memory().unwrap();
        for t in [
            "apps",
            "window_spans",
            "idle_spans",
            "timer_sessions",
            "timer_slices",
            "daily_notes",
            "app_settings",
        ] {
            let n: i64 = db
                .conn()
                .query_row(
                    "SELECT count(*) FROM sqlite_master WHERE type='table' AND name=?1",
                    [t],
                    |r| r.get(0),
                )
                .unwrap();
            assert_eq!(n, 1, "{t}");
        }
    }

    #[test]
    fn upgrade_from_v1_keeps_data_and_seeds_presets() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("t.db");
        let mut c = Connection::open(&path).unwrap();
        Migrations::new(vec![M::up(SCHEMA_V1)])
            .to_latest(&mut c)
            .unwrap();
        c.execute_batch(
            "INSERT INTO timer_sessions (kind, start_ms, end_ms) VALUES ('free', 1, 2);
             INSERT INTO timer_slices (session_id, start_ms, end_ms) VALUES (1, 1000, 8000);
             INSERT INTO apps (app_key, display_name, updated_ms) VALUES ('a.exe', 'A', 0);
             INSERT INTO window_spans (start_ms, end_ms, app_key, title) VALUES (100, 5100, 'a.exe', 't');",
        )
        .unwrap();
        drop(c);
        for _ in 0..2 {
            let db = Db::open(&path).unwrap();
            let n = |sql: &str| -> i64 { db.conn().query_row(sql, [], |r| r.get(0)).unwrap() };
            assert_eq!(
                n("SELECT count(*) FROM timer_sessions WHERE focus_id IS NULL"),
                1
            );
            assert_eq!(n("SELECT count(*) FROM categories"), 10);
            assert_eq!(n("SELECT count(*) FROM focuses"), 1);
            assert_eq!(n("SELECT sum(end_ms - start_ms) FROM timer_slices"), 7000);
            assert_eq!(n("SELECT sum(end_ms - start_ms) FROM window_spans"), 5000);
        }
    }

    #[test]
    fn local_day_contains_the_instant_and_days_join() {
        let db = Db::open_in_memory().unwrap();
        let d = db.local_day(1_800_000_000_000).unwrap();
        assert!(d.start_ms <= 1_800_000_000_000 && 1_800_000_000_000 < d.end_ms);
        assert_eq!(db.local_day(d.end_ms - 1).unwrap().key, d.key);
        assert_eq!(db.local_day(d.end_ms).unwrap().start_ms, d.end_ms);
    }

    #[test]
    fn settings_round_trip() {
        let db = Db::open_in_memory().unwrap();
        db.set_setting("close_notice_seen", "1").unwrap();
        assert_eq!(
            db.get_setting("close_notice_seen").unwrap().as_deref(),
            Some("1")
        );
        assert_eq!(db.get_setting("missing").unwrap(), None);
    }

    #[test]
    fn file_db_uses_wal() {
        let dir = tempfile::tempdir().unwrap();
        let db = Db::open(&dir.path().join("t.db")).unwrap();
        let mode: String = db
            .conn()
            .query_row("PRAGMA journal_mode", [], |r| r.get(0))
            .unwrap();
        assert_eq!(mode, "wal");
    }
}
