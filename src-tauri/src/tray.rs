//! Tray strings, tooltip text, tray construction and change-only updates.
use std::collections::HashMap;
use std::sync::Mutex;
use studytracker_core::engine::{Snapshot, TimerView};
use studytracker_core::time::format_clock;
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIcon, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, Wry};

const TR: &str = include_str!("../../src/locales/tr.json");
const EN: &str = include_str!("../../src/locales/en.json");

pub struct TrayStrings {
    pub show: String,
    pub hide: String,
    pub start: String,
    pub pause: String,
    pub quit: String,
    map: HashMap<String, String>,
}

impl TrayStrings {
    /// `tr`, `tr-*` and `tr_*` select Turkish; anything else is English.
    pub fn for_lang(lang: &str) -> TrayStrings {
        let is_tr = lang == "tr" || lang.starts_with("tr-") || lang.starts_with("tr_");
        let map: HashMap<String, String> =
            serde_json::from_str(if is_tr { TR } else { EN }).unwrap_or_default();
        let get = |k: &str| map.get(k).cloned().unwrap_or_default();
        TrayStrings {
            show: get("tray.show"),
            hide: get("tray.hide"),
            start: get("tray.start"),
            pause: get("tray.pause"),
            quit: get("tray.quit"),
            map,
        }
    }

    /// "Start · Stopwatch": the toggle action followed by the timer's name.
    pub fn timer_label(&self, timer: &TimerView) -> String {
        let action = if timer.running {
            &self.pause
        } else {
            &self.start
        };
        let key = match timer.focus.as_ref() {
            Some(f) => f.preset.as_ref().map(|p| format!("category.{p}")),
            None => Some("timer.free".to_string()),
        };
        let name = timer
            .focus
            .as_ref()
            .and_then(|f| f.name.clone())
            .or_else(|| key.and_then(|k| self.map.get(&k).cloned()));
        match name {
            // `&` is a menu mnemonic prefix; `&&` shows a literal one.
            Some(n) => format!("{action} · {}", n.replace('&', "&&")),
            None => action.clone(),
        }
    }
}

pub fn tooltip(snap: &Snapshot) -> String {
    format!("StudyTracker · {}", format_clock(snap.timer.elapsed_ms))
}

/// What the tray currently shows; `None` forces the next refresh to write it.
#[derive(Default)]
struct Shown {
    tooltip: String,
    timer_label: Option<String>,
    visible: Option<bool>,
}

pub struct TrayUi {
    tray: TrayIcon,
    window_item: MenuItem<Wry>,
    timer_item: MenuItem<Wry>,
    quit_item: MenuItem<Wry>,
    strings: Mutex<TrayStrings>,
    shown: Mutex<Shown>,
}

fn main_visible(app: &AppHandle) -> bool {
    app.get_webview_window("main")
        .and_then(|w| w.is_visible().ok())
        .unwrap_or(false)
}

pub fn show_main(app: &AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

impl TrayUi {
    /// Writes only the parts that changed since the last call.
    pub fn refresh(&self, app: &AppHandle, snap: &Snapshot) {
        let strings = self.strings.lock().unwrap_or_else(|e| e.into_inner());
        let mut shown = self.shown.lock().unwrap_or_else(|e| e.into_inner());

        let tip = tooltip(snap);
        if shown.tooltip != tip {
            let _ = self.tray.set_tooltip(Some(&tip));
            shown.tooltip = tip;
        }
        let label = strings.timer_label(&snap.timer);
        if shown.timer_label.as_ref() != Some(&label) {
            let _ = self.timer_item.set_text(&label);
            shown.timer_label = Some(label);
        }
        let visible = main_visible(app);
        if shown.visible != Some(visible) {
            let label = if visible {
                &strings.hide
            } else {
                &strings.show
            };
            let _ = self.window_item.set_text(label);
            shown.visible = Some(visible);
        }
    }

    /// Swaps the language and rewrites every label on the next refresh.
    pub fn set_lang(&self, app: &AppHandle, lang: &str, snap: &Snapshot) {
        {
            let mut strings = self.strings.lock().unwrap_or_else(|e| e.into_inner());
            *strings = TrayStrings::for_lang(lang);
            let _ = self.quit_item.set_text(&strings.quit);
        }
        {
            let mut shown = self.shown.lock().unwrap_or_else(|e| e.into_inner());
            shown.timer_label = None;
            shown.visible = None;
        }
        self.refresh(app, snap);
    }
}

pub fn build(app: &AppHandle) -> tauri::Result<TrayUi> {
    let strings = TrayStrings::for_lang("en");
    let window_item = MenuItem::with_id(app, "window", &strings.hide, true, None::<&str>)?;
    let timer_item = MenuItem::with_id(app, "timer", &strings.start, true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", &strings.quit, true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&window_item, &timer_item, &separator, &quit_item])?;

    let tray = TrayIconBuilder::new()
        .icon(tauri::include_image!("icons/tray.png"))
        .tooltip("StudyTracker · 0:00:00")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            "window" => {
                if main_visible(app) {
                    if let Some(w) = app.get_webview_window("main") {
                        let _ = w.hide();
                    }
                } else {
                    show_main(app);
                }
            }
            "timer" => {
                if let Err(e) = crate::commands::toggle_and_publish(app) {
                    eprintln!("tray toggle failed: {e}");
                }
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main(tray.app_handle());
            }
        })
        .build(app)?;

    Ok(TrayUi {
        tray,
        window_item,
        timer_item,
        quit_item,
        strings: Mutex::new(strings),
        shown: Mutex::new(Shown {
            tooltip: "StudyTracker · 0:00:00".into(),
            ..Shown::default()
        }),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use studytracker_core::engine::{FocusRef, Snapshot, TimerKind, TimerView};

    #[test]
    fn tray_strings_follow_language() {
        assert_eq!(TrayStrings::for_lang("tr").quit, "Çıkış");
        assert_eq!(TrayStrings::for_lang("de").quit, "Quit");
    }

    #[test]
    fn tooltip_shows_clock() {
        let snap = Snapshot {
            timer: TimerView {
                kind: TimerKind::Free,
                running: true,
                counting: true,
                elapsed_ms: 5_077_000,
                session_started_ms: Some(0),
                focus: None,
            },
            foreground: None,
            away: None,
            tracking_supported: true,
            now_ms: 0,
            seq: 1,
        };
        assert_eq!(tooltip(&snap), "StudyTracker · 1:24:37");
    }

    fn view(kind: TimerKind, running: bool, focus: Option<FocusRef>) -> TimerView {
        TimerView {
            kind,
            running,
            counting: running,
            elapsed_ms: 0,
            session_started_ms: None,
            focus,
        }
    }

    #[test]
    fn timer_label_names_the_current_timer() {
        let s = TrayStrings::for_lang("tr");
        let focus = |preset: Option<&str>, name: Option<&str>| FocusRef {
            id: 1,
            preset: preset.map(String::from),
            name: name.map(String::from),
            goal_ms: None,
        };
        let free = view(TimerKind::Free, false, None);
        assert_eq!(s.timer_label(&free), "Başlat · Serbest");
        let work = view(TimerKind::Focus, true, Some(focus(Some("work"), None)));
        assert_eq!(s.timer_label(&work), "Duraklat · Çalışma");
        let named = view(
            TimerKind::Focus,
            true,
            Some(focus(Some("work"), Some("Ders"))),
        );
        assert_eq!(s.timer_label(&named), "Duraklat · Ders");
        let amp = view(TimerKind::Focus, true, Some(focus(None, Some("R&D"))));
        assert_eq!(s.timer_label(&amp), "Duraklat · R&&D");
    }

    /// Every seeded preset name must exist in both locale files (the UI builds `category.<preset>`).
    #[test]
    fn every_seeded_preset_has_a_locale_key() {
        let db = studytracker_core::db::Db::open_in_memory().unwrap();
        let mut presets: Vec<String> = studytracker_core::categories::list_categories(&db)
            .unwrap()
            .into_iter()
            .filter_map(|c| c.preset)
            .collect();
        let mut stmt = db
            .conn()
            .prepare("SELECT preset FROM focuses WHERE preset IS NOT NULL")
            .unwrap();
        presets.extend(
            stmt.query_map([], |r| r.get::<_, String>(0))
                .unwrap()
                .map(Result::unwrap),
        );
        assert!(!presets.is_empty());
        for lang in ["tr", "en"] {
            let s = TrayStrings::for_lang(lang);
            for p in &presets {
                assert!(s.map.contains_key(&format!("category.{p}")), "{lang}: {p}");
            }
        }
    }
}
