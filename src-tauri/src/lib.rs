mod commands;
mod tray;
mod window;

use commands::{lock, publish};
use std::panic::AssertUnwindSafe;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use studytracker_core::db::Db;
use studytracker_core::engine::{Engine, EngineConfig, Snapshot};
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

/// One engine-thread iteration. A panic (platform crates, overflow) is logged and the
/// thread keeps ticking; `lock` recovers the poisoned mutex on the next call.
fn tick_once(engine: &SharedEngine, publish: impl FnOnce(&Snapshot)) {
    let caught = std::panic::catch_unwind(AssertUnwindSafe(|| {
        let ticked = lock(engine).tick();
        match ticked {
            Ok(snap) => publish(&snap),
            // shortcut: stderr logging until the log plugin in plan 4
            Err(e) => eprintln!("engine tick failed: {e}"),
        }
    }));
    if caught.is_err() {
        eprintln!("engine tick panicked; continuing");
    }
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
                    tick_once(&engine, |snap| publish(&handle, snap));
                    let now = SystemClock.now_ms();
                    std::thread::sleep(Duration::from_millis((1000 - now.rem_euclid(1000)) as u64));
                }
            });
            if let Some(w) = app.get_webview_window("main") {
                window::fit_main_window(&w);
            }
            Ok(())
        })
        .on_window_event(|window, event| {
            if window.label() != "main" {
                return;
            }
            match event {
                WindowEvent::Resized(size) => {
                    window::apply_zoom(window, *size, window.scale_factor().unwrap_or(1.0));
                }
                // the event's own values: no guarantee the window already reports the new scale
                WindowEvent::ScaleFactorChanged {
                    scale_factor,
                    new_inner_size,
                    ..
                } => window::apply_zoom(window, *new_inner_size, *scale_factor),
                _ => {}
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
            commands::timer_select,
            commands::timer_finish,
            commands::delete_focus,
            commands::save_focus,
            commands::list_focuses,
            commands::list_categories,
            commands::recent_apps,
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
    use super::*;
    use studytracker_core::platform::{ForegroundApp, Platform};
    use studytracker_core::time::Millis;

    /// Panics on the first foreground read, like a platform crate bug would.
    struct PanicsOnce(bool);

    impl Platform for PanicsOnce {
        fn tracking_supported(&self) -> bool {
            true
        }
        fn foreground(&mut self) -> Option<ForegroundApp> {
            if !std::mem::replace(&mut self.0, true) {
                panic!("platform panicked");
            }
            None
        }
        fn idle_ms(&mut self) -> Option<Millis> {
            None
        }
        fn screen_locked(&mut self) -> Option<bool> {
            None
        }
        fn app_icon(&mut self, _: &str) -> Option<String> {
            None
        }
    }

    #[test]
    fn engine_thread_survives_a_panicking_tick() {
        let engine = Engine::new(
            Db::open_in_memory().unwrap(),
            Box::new(PanicsOnce(false)),
            Arc::new(SystemClock),
            EngineConfig::default(),
        )
        .unwrap();
        let engine: SharedEngine = Arc::new(Mutex::new(engine));
        let mut published = 0;
        tick_once(&engine, |_| published += 1);
        tick_once(&engine, |_| published += 1);
        assert_eq!(published, 1);
    }

    #[test]
    fn idle_threshold_is_clamped_with_default() {
        assert_eq!(idle_threshold_ms(None), 300_000);
        assert_eq!(idle_threshold_ms(Some("x".into())), 300_000);
        assert_eq!(idle_threshold_ms(Some("0".into())), 60_000);
        assert_eq!(idle_threshold_ms(Some("999".into())), 3_600_000);
        assert_eq!(idle_threshold_ms(Some("10".into())), 600_000);
    }
}
