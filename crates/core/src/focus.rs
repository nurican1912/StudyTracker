//! Focuses: named rules that decide which front apps count, stored with their items.
use crate::categories::{Categorizer, CategoryInfo, list_categories};
use crate::db::Db;
use crate::platform::ForegroundApp;
use crate::time::Millis;
use anyhow::{Result, bail};
use std::collections::HashSet;

const MAX_NAME_CHARS: usize = 60;
const MAX_GOAL_MS: Millis = 86_400_000;

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum FocusMode {
    Allow,
    Deny,
}

impl FocusMode {
    fn as_str(self) -> &'static str {
        match self {
            FocusMode::Allow => "allow",
            FocusMode::Deny => "deny",
        }
    }
    fn parse(s: &str) -> FocusMode {
        if s == "deny" {
            FocusMode::Deny
        } else {
            FocusMode::Allow
        }
    }
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusInput {
    pub name: Option<String>,
    pub mode: FocusMode,
    pub goal_ms: Option<Millis>,
    pub apps: Vec<String>,
    pub categories: Vec<i64>,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AppChoice {
    pub app_key: String,
    pub display_name: String,
    pub icon: Option<String>,
}

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FocusInfo {
    pub id: i64,
    pub preset: Option<String>,
    pub name: Option<String>,
    pub mode: FocusMode,
    pub goal_ms: Option<Millis>,
    pub apps: Vec<AppChoice>,
    pub categories: Vec<CategoryInfo>,
    pub today_ms: Millis,
}

fn focus_apps(db: &Db, id: i64) -> Result<Vec<AppChoice>> {
    let mut stmt = db.conn().prepare(
        "SELECT a.app_key, a.display_name, a.icon FROM focus_apps f
         JOIN apps a ON a.app_key = f.app_key WHERE f.focus_id = ?1
         ORDER BY a.display_name COLLATE NOCASE, a.app_key",
    )?;
    let rows = stmt.query_map([id], app_choice)?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

fn app_choice(r: &rusqlite::Row) -> rusqlite::Result<AppChoice> {
    Ok(AppChoice {
        app_key: r.get(0)?,
        display_name: r.get(1)?,
        icon: r.get(2)?,
    })
}

fn focus_category_ids(db: &Db, id: i64) -> Result<Vec<i64>> {
    let mut stmt = db
        .conn()
        .prepare("SELECT category_id FROM focus_categories WHERE focus_id = ?1")?;
    let rows = stmt.query_map([id], |r| r.get(0))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn list_focuses(db: &Db, now: Millis) -> Result<Vec<FocusInfo>> {
    let day = db.local_day(now)?.key;
    let all_categories = list_categories(db)?;
    let mut stmt = db.conn().prepare(
        "SELECT id, preset, name, mode, goal_ms FROM focuses WHERE deleted_ms IS NULL ORDER BY id",
    )?;
    let rows = stmt
        .query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, Option<String>>(1)?,
                r.get::<_, Option<String>>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, Option<Millis>>(4)?,
            ))
        })?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    rows.into_iter()
        .map(|(id, preset, name, mode, goal_ms)| {
            let ids = focus_category_ids(db, id)?;
            Ok(FocusInfo {
                id,
                preset,
                name,
                mode: FocusMode::parse(&mode),
                goal_ms,
                apps: focus_apps(db, id)?,
                categories: all_categories
                    .iter()
                    .filter(|c| ids.contains(&c.id))
                    .cloned()
                    .collect(),
                today_ms: focus_day_ms(db, id, &day)?,
            })
        })
        .collect()
}

pub fn save_focus(db: &Db, id: Option<i64>, input: &FocusInput) -> Result<i64> {
    let name = input.name.as_deref().map(str::trim);
    if name.is_some_and(str::is_empty) {
        bail!("the focus name is empty");
    }
    if name.is_some_and(|n| n.chars().count() > MAX_NAME_CHARS) {
        bail!("the focus name is longer than {MAX_NAME_CHARS} characters");
    }
    if input.mode == FocusMode::Allow && input.apps.is_empty() && input.categories.is_empty() {
        bail!("an allow focus needs at least one app or category");
    }
    if input.goal_ms.is_some_and(|g| g <= 0 || g > MAX_GOAL_MS) {
        bail!("the goal must be between 1 ms and 24 hours");
    }
    let tx = db.conn().unchecked_transaction()?;
    let id = match id {
        Some(id) => {
            let preset: Option<Option<String>> = tx
                .query_row(
                    "SELECT preset FROM focuses WHERE id = ?1 AND deleted_ms IS NULL",
                    [id],
                    |r| r.get(0),
                )
                .map(Some)
                .or_else(|e| match e {
                    rusqlite::Error::QueryReturnedNoRows => Ok(None),
                    e => Err(e),
                })?;
            let Some(preset) = preset else {
                bail!("no such focus");
            };
            if name.is_none() && preset.is_none() {
                bail!("a focus needs a name");
            }
            tx.execute(
                "UPDATE focuses SET name = ?2, mode = ?3, goal_ms = ?4 WHERE id = ?1",
                rusqlite::params![id, name, input.mode.as_str(), input.goal_ms],
            )?;
            tx.execute("DELETE FROM focus_apps WHERE focus_id = ?1", [id])?;
            tx.execute("DELETE FROM focus_categories WHERE focus_id = ?1", [id])?;
            id
        }
        None => {
            if name.is_none() {
                bail!("a focus needs a name");
            }
            tx.execute(
                "INSERT INTO focuses (name, mode, goal_ms) VALUES (?1, ?2, ?3)",
                rusqlite::params![name, input.mode.as_str(), input.goal_ms],
            )?;
            tx.last_insert_rowid()
        }
    };
    for app in &input.apps {
        tx.execute(
            "INSERT OR IGNORE INTO focus_apps (focus_id, app_key) VALUES (?1, ?2)",
            rusqlite::params![id, app],
        )?;
    }
    for category in &input.categories {
        tx.execute(
            "INSERT OR IGNORE INTO focus_categories (focus_id, category_id) VALUES (?1, ?2)",
            rusqlite::params![id, category],
        )?;
    }
    tx.commit()?;
    Ok(id)
}

pub fn delete_focus(db: &Db, id: i64, now: Millis) -> Result<()> {
    db.conn().execute(
        "UPDATE focuses SET deleted_ms = ?2 WHERE id = ?1 AND deleted_ms IS NULL",
        rusqlite::params![id, now],
    )?;
    Ok(())
}

pub fn recent_apps(db: &Db, exclude: Option<&str>, limit: u32) -> Result<Vec<AppChoice>> {
    let mut stmt = db.conn().prepare(
        "SELECT app_key, display_name, icon FROM apps WHERE app_key IS NOT ?1
         ORDER BY updated_ms DESC, app_key LIMIT ?2",
    )?;
    let rows = stmt.query_map(rusqlite::params![exclude, limit], app_choice)?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

pub fn focus_day_ms(db: &Db, id: i64, day: &str) -> Result<Millis> {
    let ms: Option<Millis> = db
        .conn()
        .query_row(
            "SELECT counted_ms + manual_ms FROM focus_days WHERE focus_id = ?1 AND day = ?2",
            rusqlite::params![id, day],
            |r| r.get(0),
        )
        .map(Some)
        .or_else(|e| match e {
            rusqlite::Error::QueryReturnedNoRows => Ok(None),
            e => Err(e),
        })?;
    Ok(ms.unwrap_or(0))
}

pub struct FocusRule {
    mode: FocusMode,
    apps: HashSet<String>,
    categories: Vec<i64>,
}

impl FocusRule {
    pub fn load(db: &Db, id: i64) -> Result<FocusRule> {
        let mode: String =
            db.conn()
                .query_row("SELECT mode FROM focuses WHERE id = ?1", [id], |r| r.get(0))?;
        Ok(FocusRule {
            mode: FocusMode::parse(&mode),
            apps: focus_apps(db, id)?.into_iter().map(|a| a.app_key).collect(),
            categories: focus_category_ids(db, id)?,
        })
    }

    pub fn counts(&self, cats: &Categorizer, app: &ForegroundApp) -> bool {
        let listed = self.apps.contains(&app.app_key)
            || cats
                .category_of(&app.app_key, &app.display_name, &app.title)
                .is_some_and(|c| self.categories.iter().any(|&a| cats.is_within(c, a)));
        listed == (self.mode == FocusMode::Allow)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::app;

    fn add_app(db: &Db, key: &str, updated: Millis) {
        db.conn()
            .execute(
                "INSERT INTO apps (app_key, display_name, updated_ms) VALUES (?1, ?1, ?2)",
                rusqlite::params![key, updated],
            )
            .unwrap();
    }

    fn input(mode: FocusMode, apps: &[&str], categories: &[i64]) -> FocusInput {
        FocusInput {
            name: Some("Ders".into()),
            mode,
            goal_ms: None,
            apps: apps.iter().map(|a| a.to_string()).collect(),
            categories: categories.to_vec(),
        }
    }

    fn rule(
        db: &Db,
        mode: FocusMode,
        apps: &[&str],
        categories: &[i64],
    ) -> impl Fn(&str, &str, &str) -> bool {
        for a in apps {
            add_app(db, a, 1);
        }
        let id = save_focus(db, None, &input(mode, apps, categories)).unwrap();
        let rule = FocusRule::load(db, id).unwrap();
        let cats = Categorizer::load(db).unwrap();
        move |k: &str, n: &str, t: &str| rule.counts(&cats, &app(k, n, t))
    }

    #[test]
    fn allow_counts_listed_apps_and_categories_with_descendants() {
        let db = Db::open_in_memory().unwrap();
        let counts = rule(&db, FocusMode::Allow, &["Figma.exe"], &[1]);
        assert!(counts("Figma.exe", "Figma", ""));
        assert!(counts("Code.exe", "Visual Studio Code", "main.rs"));
        assert!(!counts("steam.exe", "Steam", ""));
    }

    #[test]
    fn deny_counts_everything_else() {
        let db = Db::open_in_memory().unwrap();
        let counts = rule(&db, FocusMode::Deny, &["Discord.exe"], &[7]);
        assert!(!counts("Discord.exe", "Discord", ""));
        assert!(!counts("steam.exe", "Steam", ""));
        assert!(counts("unknown.exe", "Unknown", ""));
    }

    #[test]
    fn save_validates_input() {
        let db = Db::open_in_memory().unwrap();
        let named = |n: Option<&str>| FocusInput {
            name: n.map(String::from),
            ..input(FocusMode::Deny, &[], &[])
        };
        assert!(save_focus(&db, None, &named(Some("  "))).is_err());
        assert!(save_focus(&db, None, &named(None)).is_err());
        assert!(save_focus(&db, None, &named(Some(&"x".repeat(61)))).is_err());
        assert!(save_focus(&db, None, &input(FocusMode::Allow, &[], &[])).is_err());
        let goal = |g| FocusInput {
            goal_ms: Some(g),
            ..input(FocusMode::Deny, &[], &[])
        };
        assert!(save_focus(&db, None, &goal(0)).is_err());
        assert!(save_focus(&db, None, &goal(86_400_001)).is_err());

        save_focus(&db, Some(1), &named(None)).unwrap();
        save_focus(&db, None, &goal(86_400_000)).unwrap();
        let id = save_focus(&db, None, &named(Some(" Ders "))).unwrap();
        let list = list_focuses(&db, 0).unwrap();
        assert_eq!(
            list.iter().find(|f| f.id == id).unwrap().name.as_deref(),
            Some("Ders")
        );
    }

    #[test]
    fn update_replaces_items_and_unknown_or_deleted_ids_fail() {
        let db = Db::open_in_memory().unwrap();
        add_app(&db, "A", 1);
        add_app(&db, "B", 2);
        let id = save_focus(&db, None, &input(FocusMode::Allow, &["A", "B"], &[])).unwrap();
        save_focus(&db, Some(id), &input(FocusMode::Allow, &["B"], &[2])).unwrap();
        let f = list_focuses(&db, 0)
            .unwrap()
            .into_iter()
            .find(|f| f.id == id)
            .unwrap();
        assert_eq!(
            f.apps
                .iter()
                .map(|a| a.app_key.as_str())
                .collect::<Vec<_>>(),
            ["B"]
        );
        assert_eq!(f.categories.iter().map(|c| c.id).collect::<Vec<_>>(), [2]);

        let same = input(FocusMode::Allow, &["B"], &[]);
        assert!(save_focus(&db, Some(99), &same).is_err());
        delete_focus(&db, id, 10).unwrap();
        assert!(save_focus(&db, Some(id), &same).is_err());
    }

    #[test]
    fn deleted_focus_leaves_the_list_but_keeps_its_days() {
        let db = Db::open_in_memory().unwrap();
        let id = save_focus(&db, None, &input(FocusMode::Deny, &[], &[])).unwrap();
        assert_eq!(id, 2);
        db.conn()
            .execute(
                "INSERT INTO focus_days (focus_id, day, counted_ms) VALUES (2, '2026-12-21', 5000)",
                [],
            )
            .unwrap();
        delete_focus(&db, 2, 10).unwrap();
        assert!(list_focuses(&db, 10).unwrap().iter().all(|f| f.id != 2));
        assert_eq!(focus_day_ms(&db, 2, "2026-12-21").unwrap(), 5000);
        assert_eq!(focus_day_ms(&db, 1, "2026-12-21").unwrap(), 0);
    }

    #[test]
    fn recent_apps_newest_first_without_the_excluded_one() {
        let db = Db::open_in_memory().unwrap();
        add_app(&db, "A", 1);
        add_app(&db, "B", 3);
        add_app(&db, "StudyTracker", 4);
        let keys = |limit| {
            recent_apps(&db, Some("StudyTracker"), limit)
                .unwrap()
                .into_iter()
                .map(|a| a.app_key)
                .collect::<Vec<_>>()
        };
        assert_eq!(keys(10), ["B", "A"]);
        assert_eq!(keys(1), ["B"]);
    }
}
