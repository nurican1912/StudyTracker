//! OS integration: foreground window, idle time, screen lock.

mod native;
#[cfg(windows)]
mod windows_lock;

use studytracker_core::platform::Platform;

pub fn native() -> Box<dyn Platform> {
    Box::new(native::NativePlatform::default())
}
