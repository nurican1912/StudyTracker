//! IPC commands. Errors cross the boundary as strings.
use crate::SharedEngine;
use crate::tray::TrayUi;
use studytracker_core::categories::{self, CategoryInfo};
use studytracker_core::engine::{Engine, Snapshot};
use studytracker_core::focus::{AppChoice, FocusInfo, FocusInput};
use studytracker_core::notes;
use studytracker_core::queries::{self, AppUsage, DaySummary};
use studytracker_core::time::{Clock, SystemClock};
use tauri::{AppHandle, Emitter, Manager, State};

/// Locks the engine; a poisoned lock is recovered, never a panic.
pub fn lock(engine: &SharedEngine) -> std::sync::MutexGuard<'_, Engine> {
    engine.lock().unwrap_or_else(|e| e.into_inner())
}

/// Emits the snapshot to the UI and syncs the tray. Tray and menu calls block on the
/// main thread, so the refresh always runs there (inline when already on it).
pub fn publish(app: &AppHandle, snap: &Snapshot) {
    let _ = app.emit("engine:snapshot", snap);
    let (a, s) = (app.clone(), snap.clone());
    let _ = app.run_on_main_thread(move || a.state::<TrayUi>().refresh(&a, &s));
}

fn run_timer<E: ToString>(
    app: &AppHandle,
    engine: &SharedEngine,
    f: impl FnOnce(&mut Engine) -> Result<Snapshot, E>,
) -> Result<Snapshot, String> {
    let snap = f(&mut lock(engine)).map_err(|e| e.to_string())?;
    publish(app, &snap);
    Ok(snap)
}

/// Shared by the `timer_toggle` command and the tray menu.
pub fn toggle_and_publish(app: &AppHandle) -> Result<Snapshot, String> {
    run_timer(app, &app.state::<SharedEngine>(), |e| e.toggle())
}

#[tauri::command]
pub fn get_snapshot(engine: State<SharedEngine>) -> Snapshot {
    lock(&engine).snapshot()
}

#[tauri::command]
pub fn timer_start(app: AppHandle, engine: State<SharedEngine>) -> Result<Snapshot, String> {
    run_timer(&app, &engine, |e| e.start())
}

#[tauri::command]
pub fn timer_pause(app: AppHandle, engine: State<SharedEngine>) -> Result<Snapshot, String> {
    run_timer(&app, &engine, |e| e.pause())
}

#[tauri::command]
pub fn timer_toggle(app: AppHandle, engine: State<SharedEngine>) -> Result<Snapshot, String> {
    run_timer(&app, &engine, |e| e.toggle())
}

#[tauri::command]
pub fn timer_reset(app: AppHandle, engine: State<SharedEngine>) -> Result<Snapshot, String> {
    run_timer(&app, &engine, |e| e.reset())
}

#[tauri::command]
pub fn timer_select(
    app: AppHandle,
    engine: State<SharedEngine>,
    focus_id: Option<i64>,
    start: bool,
) -> Result<Snapshot, String> {
    run_timer(&app, &engine, |e| e.select(focus_id, start))
}

#[tauri::command]
pub fn timer_finish(app: AppHandle, engine: State<SharedEngine>) -> Result<Snapshot, String> {
    run_timer(&app, &engine, |e| e.finish_focus())
}

#[tauri::command]
pub fn delete_focus(
    app: AppHandle,
    engine: State<SharedEngine>,
    id: i64,
) -> Result<Snapshot, String> {
    run_timer(&app, &engine, |e| e.delete_focus(id))
}

#[tauri::command]
pub fn save_focus(
    app: AppHandle,
    engine: State<SharedEngine>,
    id: Option<i64>,
    input: FocusInput,
) -> Result<i64, String> {
    let mut e = lock(&engine);
    let id = e.save_focus(id, &input).map_err(|e| e.to_string())?;
    let snap = e.snapshot();
    drop(e);
    publish(&app, &snap);
    Ok(id)
}

#[tauri::command]
pub fn list_focuses(engine: State<SharedEngine>) -> Result<Vec<FocusInfo>, String> {
    lock(&engine).list_focuses().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn list_categories(engine: State<SharedEngine>) -> Result<Vec<CategoryInfo>, String> {
    categories::list_categories(lock(&engine).db()).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn recent_apps(engine: State<SharedEngine>, limit: u32) -> Result<Vec<AppChoice>, String> {
    lock(&engine).recent_apps(limit).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn day_summary(
    engine: State<SharedEngine>,
    from_ms: i64,
    to_ms: i64,
) -> Result<DaySummary, String> {
    queries::day_summary(lock(&engine).db(), from_ms, to_ms).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn top_apps(
    engine: State<SharedEngine>,
    from_ms: i64,
    to_ms: i64,
    limit: u32,
) -> Result<Vec<AppUsage>, String> {
    queries::top_apps(lock(&engine).db(), from_ms, to_ms, limit).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn get_note(engine: State<SharedEngine>, day: String) -> Result<String, String> {
    notes::get_note(lock(&engine).db(), &day).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn set_note(engine: State<SharedEngine>, day: String, text: String) -> Result<(), String> {
    notes::set_note(lock(&engine).db(), &day, &text, SystemClock.now_ms())
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn hide_to_tray(app: AppHandle, engine: State<SharedEngine>) -> Result<(), String> {
    lock(&engine)
        .db()
        .set_setting("close_notice_seen", "1")
        .map_err(|e| e.to_string())?;
    if let Some(w) = app.get_webview_window("main") {
        w.hide().map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
pub fn set_locale(app: AppHandle, engine: State<SharedEngine>, lang: String) {
    let snap = lock(&engine).snapshot();
    let a = app.clone();
    let _ = app.run_on_main_thread(move || a.state::<TrayUi>().set_lang(&a, &lang, &snap));
}

#[tauri::command]
pub fn os_name() -> &'static str {
    match std::env::consts::OS {
        "windows" => "windows",
        "macos" => "macos",
        _ => "linux",
    }
}
