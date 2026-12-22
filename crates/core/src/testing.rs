use crate::platform::{ForegroundApp, Platform};
use crate::time::{Clock, Millis};
use std::collections::HashMap;
use std::sync::atomic::{AtomicI64, Ordering};
use std::sync::{Arc, Mutex};

#[derive(Clone)]
pub struct FakeClock(Arc<AtomicI64>);

impl FakeClock {
    pub fn new(start: Millis) -> Self {
        Self(Arc::new(AtomicI64::new(start)))
    }
    pub fn set(&self, ms: Millis) {
        self.0.store(ms, Ordering::SeqCst);
    }
    pub fn advance(&self, ms: Millis) {
        self.0.fetch_add(ms, Ordering::SeqCst);
    }
}

impl Clock for FakeClock {
    fn now_ms(&self) -> Millis {
        self.0.load(Ordering::SeqCst)
    }
}

#[derive(Default)]
pub struct FakeState {
    pub fg: Option<ForegroundApp>,
    pub idle_ms: Option<Millis>,
    pub locked: Option<bool>,
    pub supported: bool,
    pub icons: HashMap<String, String>,
    pub icon_requests: Vec<String>,
}

pub struct FakePlatform(Arc<Mutex<FakeState>>);

impl FakePlatform {
    pub fn new() -> (FakePlatform, Arc<Mutex<FakeState>>) {
        let state = Arc::new(Mutex::new(FakeState {
            supported: true,
            ..Default::default()
        }));
        (FakePlatform(state.clone()), state)
    }
}

impl Platform for FakePlatform {
    fn tracking_supported(&self) -> bool {
        self.0.lock().unwrap().supported
    }
    fn foreground(&mut self) -> Option<ForegroundApp> {
        self.0.lock().unwrap().fg.clone()
    }
    fn idle_ms(&mut self) -> Option<Millis> {
        self.0.lock().unwrap().idle_ms
    }
    fn screen_locked(&mut self) -> Option<bool> {
        self.0.lock().unwrap().locked
    }
    fn app_icon(&mut self, app_key: &str) -> Option<String> {
        let mut s = self.0.lock().unwrap();
        s.icon_requests.push(app_key.to_string());
        s.icons.get(app_key).cloned()
    }
}

pub fn app(key: &str, name: &str, title: &str) -> ForegroundApp {
    ForegroundApp {
        app_key: key.into(),
        display_name: name.into(),
        title: title.into(),
        exe_path: None,
        own: false,
    }
}

pub fn own_app() -> ForegroundApp {
    ForegroundApp {
        own: true,
        ..app("studytracker.exe", "StudyTracker", "StudyTracker")
    }
}
