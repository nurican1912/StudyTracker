//! Read-only day queries over the tracked spans.
use crate::db::Db;
use crate::time::Millis;
use anyhow::Result;
use rusqlite::params;

#[derive(Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DaySummary {
    pub active_ms: Millis,
    pub idle_ms: Millis,
}

#[derive(Debug, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppUsage {
    pub app_key: String,
    pub display_name: String,
    pub icon: Option<String>,
    pub ms: Millis,
}

/// Tracked and idle time with every span clipped to `[from_ms, to_ms)`.
pub fn day_summary(db: &Db, from_ms: Millis, to_ms: Millis) -> Result<DaySummary> {
    let sum = |table: &str| -> Result<Millis> {
        Ok(db.conn().query_row(
            &format!(
                "SELECT IFNULL(SUM(MAX(0, MIN(end_ms, ?2) - MAX(start_ms, ?1))), 0)
                 FROM {table} WHERE end_ms > ?1 AND start_ms < ?2"
            ),
            params![from_ms, to_ms],
            |r| r.get(0),
        )?)
    };
    Ok(DaySummary {
        active_ms: sum("window_spans")?,
        idle_ms: sum("idle_spans")?,
    })
}

pub fn top_apps(db: &Db, from_ms: Millis, to_ms: Millis, limit: u32) -> Result<Vec<AppUsage>> {
    let mut stmt = db.conn().prepare(
        "SELECT w.app_key, a.display_name, a.icon,
                SUM(MAX(0, MIN(w.end_ms, ?2) - MAX(w.start_ms, ?1))) AS ms
         FROM window_spans w JOIN apps a ON a.app_key = w.app_key
         WHERE w.end_ms > ?1 AND w.start_ms < ?2
         GROUP BY w.app_key
         HAVING ms > 0
         ORDER BY ms DESC, w.app_key ASC
         LIMIT ?3",
    )?;
    let rows = stmt.query_map(params![from_ms, to_ms, limit], |r| {
        Ok(AppUsage {
            app_key: r.get(0)?,
            display_name: r.get(1)?,
            icon: r.get(2)?,
            ms: r.get(3)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

#[cfg(test)]
mod tests {
    use super::*;

    const H: Millis = 3_600_000;

    fn span(db: &Db, start: Millis, end: Millis, key: &str) {
        db.conn()
            .execute(
                "INSERT INTO apps (app_key, display_name, exe_path, icon, updated_ms) VALUES (?1, ?1, NULL, ?2, 0) ON CONFLICT DO NOTHING",
                rusqlite::params![key, format!("icon-{key}")],
            )
            .unwrap();
        db.conn()
            .execute(
                "INSERT INTO window_spans (start_ms, end_ms, app_key, title) VALUES (?1, ?2, ?3, '')",
                rusqlite::params![start, end, key],
            )
            .unwrap();
    }

    #[test]
    fn day_summary_clips_to_range() {
        let db = Db::open_in_memory().unwrap();
        span(&db, 0, 2 * H, "Code");
        db.conn()
            .execute(
                "INSERT INTO idle_spans (start_ms, end_ms, reason) VALUES (?1, ?2, 'idle')",
                rusqlite::params![2 * H, 9_000_000],
            )
            .unwrap();
        let s = day_summary(&db, H, 8_000_000).unwrap();
        assert_eq!(
            s,
            DaySummary {
                active_ms: H,
                idle_ms: 800_000
            }
        );
    }

    #[test]
    fn top_apps_orders_by_time_and_limits() {
        let db = Db::open_in_memory().unwrap();
        span(&db, 0, 3 * H, "Code");
        span(&db, 3 * H, 4 * H, "chrome");
        span(&db, 4 * H, 6 * H, "Claude");
        let top = top_apps(&db, 0, 10 * H, 2).unwrap();
        assert_eq!(
            top,
            vec![
                AppUsage {
                    app_key: "Code".into(),
                    display_name: "Code".into(),
                    icon: Some("icon-Code".into()),
                    ms: 3 * H
                },
                AppUsage {
                    app_key: "Claude".into(),
                    display_name: "Claude".into(),
                    icon: Some("icon-Claude".into()),
                    ms: 2 * H
                },
            ]
        );
    }
}
