//! Daily notes, one per day.
use crate::db::Db;
use crate::time::Millis;
use anyhow::Result;
use rusqlite::{OptionalExtension, params};

pub fn get_note(db: &Db, day: &str) -> Result<String> {
    Ok(db
        .conn()
        .query_row("SELECT text FROM daily_notes WHERE day = ?1", [day], |r| {
            r.get(0)
        })
        .optional()?
        .unwrap_or_default())
}

/// Stores `text` as given; empty or whitespace-only text deletes the row.
pub fn set_note(db: &Db, day: &str, text: &str, now: Millis) -> Result<()> {
    if text.trim().is_empty() {
        db.conn()
            .execute("DELETE FROM daily_notes WHERE day = ?1", [day])?;
    } else {
        db.conn().execute(
            "INSERT INTO daily_notes (day, text, updated_ms) VALUES (?1, ?2, ?3)
             ON CONFLICT(day) DO UPDATE SET text = excluded.text, updated_ms = excluded.updated_ms",
            params![day, text, now],
        )?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn note_round_trip_and_empty_deletes() {
        let db = Db::open_in_memory().unwrap();
        set_note(&db, "2026-12-16", "x", 1).unwrap();
        assert_eq!(get_note(&db, "2026-12-16").unwrap(), "x");
        set_note(&db, "2026-12-16", "  ", 2).unwrap();
        assert_eq!(get_note(&db, "2026-12-16").unwrap(), "");
        let rows: i64 = db
            .conn()
            .query_row("SELECT COUNT(*) FROM daily_notes", [], |r| r.get(0))
            .unwrap();
        assert_eq!(rows, 0);
    }
}
