mod commands;
mod tray;

use commands::{lock, publish};
use std::sync::{Arc, Mutex};
use std::time::Duration;
use studytracker_core::db::Db;
use studytracker_core::engine::{Engine, EngineConfig};
use studytracker_core::time::{Clock, SystemClock};
use tauri::{Manager, RunEvent, WindowEvent};

pub type SharedEngine = Arc<Mutex<Engine>>;

/// Minutes from settings, clamped to 1..=60; 5 when missing or unparsable.
fn idle_threshold_ms(setting: Option<String>) -> i64 {
    let minutes = setting
        .and_then(|s| s.trim().parse::<i64>().ok())
        .unwrap_or(5)
        .clamp(1, 60);
    minutes * 60_000
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            tray::show_main(app);
        }))
        .setup(|app| {
            let dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&dir)?;
            let db = Db::open(&dir.join("studytracker.db"))?;
            let cfg = EngineConfig {
                idle_threshold_ms: idle_threshold_ms(
                    db.get_setting("idle_threshold_minutes").ok().flatten(),
                ),
            };
            let engine = Engine::new(
                db,
                studytracker_platform::native(),
                Arc::new(SystemClock),
                cfg,
            )?;
            let engine: SharedEngine = Arc::new(Mutex::new(engine));
            app.manage(engine.clone());
            app.manage(tray::build(app.handle())?);

            let handle = app.handle().clone();
            std::thread::spawn(move || {
                loop {
                    let ticked = lock(&engine).tick();
                    match ticked {
                        Ok(snap) => publish(&handle, &snap),
                        // shortcut: stderr logging until the log plugin in plan 4
                        Err(e) => eprintln!("engine tick failed: {e}"),
                    }
                    let now = SystemClock.now_ms();
                    std::thread::sleep(Duration::from_millis((1000 - now.rem_euclid(1000)) as u64));
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let seen = {
                    let engine = window.state::<SharedEngine>();
                    lock(&engine)
                        .db()
                        .get_setting("close_notice_seen")
                        .ok()
                        .flatten()
                };
                if seen.as_deref() == Some("1") {
                    let _ = window.hide();
                } else {
                    let _ = tauri::Emitter::emit(window, "app:close-notice", ());
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_snapshot,
            commands::timer_start,
            commands::timer_pause,
            commands::timer_toggle,
            commands::timer_reset,
            commands::day_summary,
            commands::top_apps,
            commands::get_note,
            commands::set_note,
            commands::hide_to_tray,
            commands::set_locale,
            commands::os_name,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app, event| {
        if let RunEvent::Exit = event {
            let engine = app.state::<SharedEngine>();
            if let Err(e) = lock(&engine).shutdown() {
                eprintln!("engine shutdown failed: {e}");
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::idle_threshold_ms;

    #[test]
    fn idle_threshold_is_clamped_with_default() {
        assert_eq!(idle_threshold_ms(None), 300_000);
        assert_eq!(idle_threshold_ms(Some("x".into())), 300_000);
        assert_eq!(idle_threshold_ms(Some("0".into())), 60_000);
        assert_eq!(idle_threshold_ms(Some("999".into())), 3_600_000);
        assert_eq!(idle_threshold_ms(Some("10".into())), 600_000);
    }
}
