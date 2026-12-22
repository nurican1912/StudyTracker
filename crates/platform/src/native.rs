use std::collections::HashMap;

use studytracker_core::platform::{ForegroundApp, Platform};
use studytracker_core::time::Millis;

#[derive(Default)]
pub(crate) struct NativePlatform {
    windows: HashMap<String, x_win::WindowInfo>,
}

pub(crate) fn to_foreground(
    path: &str,
    exec_name: &str,
    name: &str,
    title: &str,
) -> Option<ForegroundApp> {
    // Split on both separators so the key is the file name whichever OS produced the path.
    let app_key = match path.rsplit(['\\', '/']).next().filter(|f| !f.is_empty()) {
        Some(file) => file,
        None => Some(exec_name).filter(|e| !e.is_empty())?,
    };
    let display_name = if name.is_empty() {
        app_key.strip_suffix(".exe").unwrap_or(app_key)
    } else {
        name
    };
    Some(ForegroundApp {
        app_key: app_key.to_string(),
        display_name: display_name.to_string(),
        title: title.to_string(),
        exe_path: (!path.is_empty()).then(|| path.to_string()),
        own: false,
    })
}

impl Platform for NativePlatform {
    fn tracking_supported(&self) -> bool {
        // shortcut: Wayland unsupported until plan 4 (x-win GNOME extension)
        // cfg! (not #[cfg]) so Windows clippy checks this expression too.
        !(cfg!(target_os = "linux")
            && std::env::var("XDG_SESSION_TYPE").is_ok_and(|v| v == "wayland"))
    }

    fn foreground(&mut self) -> Option<ForegroundApp> {
        let w = x_win::get_active_window().ok()?;
        let mut app = to_foreground(&w.info.path, &w.info.exec_name, &w.info.name, &w.title)?;
        app.own = w.info.process_id == std::process::id();
        self.windows.insert(app.app_key.clone(), w);
        Some(app)
    }

    fn idle_ms(&mut self) -> Option<Millis> {
        let idle = user_idle::UserIdle::get_time().ok()?;
        Millis::try_from(idle.as_milliseconds()).ok()
    }

    fn screen_locked(&mut self) -> Option<bool> {
        #[cfg(windows)]
        return crate::windows_lock::is_locked();
        // shortcut: macOS/Linux lock detection lands in plan 4; idle detection still removes the time retroactively
        #[cfg(not(windows))]
        None
    }

    fn app_icon(&mut self, app_key: &str) -> Option<String> {
        let icon = x_win::get_window_icon(self.windows.get(app_key)?).ok()?;
        // x-win returns a full `data:image/png;base64,...` URL (empty payload when it found no icon).
        Some(icon.data).filter(|d| !d.ends_with("base64,"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn key_is_exe_file_name() {
        let a = to_foreground(
            r"C:\Program Files\Microsoft VS Code\Code.exe",
            "Code",
            "Visual Studio Code",
            "main.rs",
        )
        .unwrap();
        assert_eq!(
            (a.app_key.as_str(), a.display_name.as_str()),
            ("Code.exe", "Visual Studio Code")
        );
    }

    #[test]
    fn falls_back_to_exec_name_and_key_as_name() {
        let a = to_foreground("", "firefox", "", "x").unwrap();
        assert_eq!(
            (a.app_key.as_str(), a.display_name.as_str()),
            ("firefox", "firefox")
        );
    }

    #[test]
    fn display_name_strips_exe_extension() {
        assert_eq!(
            to_foreground(r"C:\x\steam.exe", "", "", "")
                .unwrap()
                .display_name,
            "steam"
        );
    }

    #[test]
    fn nothing_known_is_none() {
        assert!(to_foreground("", "", "", "t").is_none());
    }
}
