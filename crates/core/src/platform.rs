use crate::time::Millis;

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ForegroundApp {
    pub app_key: String,
    pub display_name: String,
    pub title: String,
    pub exe_path: Option<String>,
    /// StudyTracker's own window.
    pub own: bool,
}

pub trait Platform: Send {
    fn tracking_supported(&self) -> bool;
    fn foreground(&mut self) -> Option<ForegroundApp>;
    fn idle_ms(&mut self) -> Option<Millis>;
    fn screen_locked(&mut self) -> Option<bool>;
    /// PNG data URL for the app's icon.
    fn app_icon(&mut self, app_key: &str) -> Option<String>;
}
