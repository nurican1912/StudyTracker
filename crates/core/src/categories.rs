//! Category tree and rule matching over app keys, display names and window titles.
use crate::db::Db;
use anyhow::Result;
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryInfo {
    pub id: i64,
    pub parent_id: Option<i64>,
    pub depth: u32,
    pub preset: Option<String>,
    pub name: Option<String>,
    pub color: String,
}

/// Used when no ancestor has a colour (a user-made root).
const FALLBACK_COLOR: &str = "#71717A";

struct Row {
    id: i64,
    parent_id: Option<i64>,
    preset: Option<String>,
    name: Option<String>,
    color: Option<String>,
}

fn load_rows(db: &Db) -> Result<Vec<Row>> {
    let mut stmt = db
        .conn()
        .prepare("SELECT id, parent_id, preset, name, color FROM categories ORDER BY sort, id")?;
    let rows = stmt.query_map([], |r| {
        Ok(Row {
            id: r.get(0)?,
            parent_id: r.get(1)?,
            preset: r.get(2)?,
            name: r.get(3)?,
            color: r.get(4)?,
        })
    })?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

/// Depth-first, so parents come before children and siblings stay in `sort` order.
fn walk<'a>(rows: &'a [Row], parent: Option<i64>, depth: u32, out: &mut Vec<(&'a Row, u32)>) {
    for row in rows.iter().filter(|r| r.parent_id == parent) {
        out.push((row, depth));
        walk(rows, Some(row.id), depth + 1, out);
    }
}

pub fn list_categories(db: &Db) -> Result<Vec<CategoryInfo>> {
    let rows = load_rows(db)?;
    let mut ordered = Vec::new();
    walk(&rows, None, 0, &mut ordered);
    let mut colors: HashMap<i64, String> = HashMap::new();
    let mut out = Vec::with_capacity(ordered.len());
    for (row, depth) in ordered {
        let color = row
            .color
            .clone()
            .or_else(|| row.parent_id.and_then(|p| colors.get(&p).cloned()))
            .unwrap_or_else(|| FALLBACK_COLOR.to_string());
        colors.insert(row.id, color.clone());
        out.push(CategoryInfo {
            id: row.id,
            parent_id: row.parent_id,
            depth,
            preset: row.preset.clone(),
            name: row.name.clone(),
            color,
        });
    }
    Ok(out)
}

/// Lowercase, dotless i to i, combining dot above dropped, so "İ", "I" and "ı" all meet "i".
fn fold(s: &str) -> String {
    s.to_lowercase()
        .chars()
        .filter(|&c| c != '\u{307}')
        .map(|c| if c == 'ı' { 'i' } else { c })
        .collect()
}

/// The pattern must start at a word, unless it begins with a symbol itself (".pdf").
fn matches(haystack: &str, pattern: &str) -> bool {
    let free_start = pattern.chars().next().is_some_and(|c| !c.is_alphanumeric());
    // `match_indices` skips overlapping hits, so step one char past each start.
    let mut from = 0;
    while let Some(off) = haystack[from..].find(pattern) {
        let i = from + off;
        if free_start
            || haystack[..i]
                .chars()
                .next_back()
                .is_none_or(|c| !c.is_alphanumeric())
        {
            return true;
        }
        from = i + haystack[i..].chars().next().map_or(1, char::len_utf8);
    }
    false
}

pub struct Categorizer {
    parent: HashMap<i64, Option<i64>>,
    work: Option<i64>,
    /// (folded pattern, category), deepest category first, then tree order, then rule id.
    rules: Vec<(String, i64)>,
}

impl Categorizer {
    pub fn load(db: &Db) -> Result<Categorizer> {
        let rows = load_rows(db)?;
        let mut ordered = Vec::new();
        walk(&rows, None, 0, &mut ordered);
        let rank: HashMap<i64, (u32, usize)> = ordered
            .iter()
            .enumerate()
            .map(|(i, (row, depth))| (row.id, (*depth, i)))
            .collect();
        let mut stmt = db
            .conn()
            .prepare("SELECT pattern, category_id FROM category_rules ORDER BY id")?;
        let mut rules = stmt
            .query_map([], |r| {
                Ok((fold(&r.get::<_, String>(0)?), r.get::<_, i64>(1)?))
            })?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        // stable sort keeps rule id order inside a category
        rules.sort_by_key(|(_, c)| {
            let (depth, order) = rank.get(c).copied().unwrap_or((0, usize::MAX));
            (std::cmp::Reverse(depth), order)
        });
        Ok(Categorizer {
            parent: rows.iter().map(|r| (r.id, r.parent_id)).collect(),
            work: rows
                .iter()
                .find(|r| r.preset.as_deref() == Some("work"))
                .map(|r| r.id),
            rules,
        })
    }

    pub fn category_of(&self, app_key: &str, display_name: &str, title: &str) -> Option<i64> {
        let haystacks = [fold(display_name), fold(app_key), fold(title)];
        self.rules
            .iter()
            .find(|(pattern, _)| haystacks.iter().any(|h| matches(h, pattern)))
            .map(|&(_, category)| category)
    }

    /// True for the category itself.
    pub fn is_within(&self, category: i64, ancestor: i64) -> bool {
        let mut at = Some(category);
        while let Some(id) = at {
            if id == ancestor {
                return true;
            }
            at = self.parent.get(&id).copied().flatten();
        }
        false
    }

    pub fn is_work(&self, category: i64) -> bool {
        self.work.is_some_and(|w| self.is_within(category, w))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn add_rule(db: &Db, category: i64, pattern: &str) {
        db.conn()
            .execute(
                "INSERT INTO category_rules (category_id, pattern) VALUES (?1, ?2)",
                rusqlite::params![category, pattern],
            )
            .unwrap();
    }

    fn preset(db: &Db, key: &str, name: &str, title: &str) -> Option<String> {
        let cats = Categorizer::load(db).unwrap();
        let id = cats.category_of(key, name, title)?;
        db.conn()
            .query_row("SELECT preset FROM categories WHERE id = ?1", [id], |r| {
                r.get(0)
            })
            .unwrap()
    }

    #[test]
    fn matching_folds_turkish_letters_and_starts_at_a_word() {
        let db = Db::open_in_memory().unwrap();
        add_rule(&db, 5, "ders");
        add_rule(&db, 5, "ılık");
        let p = |k: &str, n: &str, t: &str| preset(&db, k, n, t);
        assert_eq!(p("x.exe", "x", "DERSLER").as_deref(), Some("learning"));
        assert_eq!(p("x.exe", "x", "ILIK su").as_deref(), Some("learning"));
        assert_eq!(p("x.exe", "x", "Online Banking"), None); // not "Anki"
        assert_eq!(
            p("chrome.exe", "Google Chrome", "ozet.pdf").as_deref(),
            Some("documents") // rule starts with a symbol
        );
    }

    #[test]
    fn overlapping_occurrences_are_all_checked() {
        assert!(matches("ba a a", "a a")); // the hit inside "ba" fails, the overlapping one passes
        assert!(!matches("ba a", "a a"));
    }

    #[test]
    fn deepest_category_wins_then_tree_order() {
        let db = Db::open_in_memory().unwrap();
        add_rule(&db, 1, "Netflix");
        let p = |t: &str| preset(&db, "chrome.exe", "Google Chrome", t);
        assert_eq!(p("Netflix").as_deref(), Some("video"));
        assert_eq!(p("Khan Academy - YouTube").as_deref(), Some("learning"));
    }

    #[test]
    fn work_includes_descendants_only() {
        let db = Db::open_in_memory().unwrap();
        let cats = Categorizer::load(&db).unwrap();
        assert!(cats.is_work(1) && cats.is_work(2) && !cats.is_work(6));
        assert!(cats.is_within(8, 7) && !cats.is_within(7, 8));
    }

    #[test]
    fn list_is_in_tree_order_with_inherited_colours() {
        let db = Db::open_in_memory().unwrap();
        let list = list_categories(&db).unwrap();
        assert_eq!(
            list.iter().map(|c| c.id).collect::<Vec<_>>(),
            (1..=10).collect::<Vec<_>>()
        );
        assert_eq!(
            list.iter().map(|c| c.depth).collect::<Vec<_>>(),
            [0, 1, 1, 1, 1, 0, 0, 1, 1, 1]
        );
        assert_eq!(list[1].color, "#2563EB");
        assert_eq!(list[9].color, "#DB2777");
    }
}
