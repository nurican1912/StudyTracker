use tauri::{LogicalSize, Manager, PhysicalSize, WebviewWindow, Window};

const BASE_W: f64 = 960.0;
const BASE_H: f64 = 760.0;
const MAX_ZOOM: f64 = 2.0;
const MIN_W: f64 = 720.0;
const MIN_H: f64 = 600.0;
const OPEN_FRACTION: f64 = 0.75;

/// Page zoom for a window of this logical size: windows below 960x760 keep zoom 1 and the layout sees their real size.
pub fn ui_zoom(width: f64, height: f64) -> f64 {
    (height / BASE_H).min(width / BASE_W).clamp(1.0, MAX_ZOOM)
}

/// Opening size from the work area (logical px). max then min, since `clamp` panics when work < minimum.
pub fn initial_size(work_width: f64, work_height: f64) -> (f64, f64) {
    let fit = |work: f64, min: f64| (work * OPEN_FRACTION).max(min).min(work);
    (fit(work_width, MIN_W), fit(work_height, MIN_H))
}

/// Sizes, centres and shows the main window. Failures are ignored: the config size applies.
pub fn fit_main_window(window: &WebviewWindow) {
    // no current monitor (e.g. Wayland): use the first available one
    let monitor = match window.current_monitor() {
        Ok(Some(m)) => Some(m),
        _ => window
            .available_monitors()
            .ok()
            .and_then(|monitors| monitors.into_iter().next()),
    };
    if let Some(monitor) = monitor {
        let work = monitor
            .work_area()
            .size
            .to_logical::<f64>(monitor.scale_factor());
        let (w, h) = initial_size(work.width, work.height);
        let _ = window.set_size(LogicalSize::new(w, h));
        let _ = window.center();
        let _ = window.set_zoom(ui_zoom(w, h));
    }
    // shown last (also with no monitor at all) so the window never flashes at the wrong size
    let _ = window.show();
}

pub fn apply_zoom(window: &Window, size: PhysicalSize<u32>, scale_factor: f64) {
    // a minimized window reports 0x0 on Windows
    if size.width == 0 || size.height == 0 {
        return;
    }
    let logical = size.to_logical::<f64>(scale_factor);
    if let Some(webview) = window.app_handle().get_webview_window(window.label()) {
        let _ = webview.set_zoom(ui_zoom(logical.width, logical.height));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zoom_is_one_at_or_below_base_size() {
        assert_eq!(ui_zoom(960.0, 760.0), 1.0);
        assert_eq!(ui_zoom(720.0, 600.0), 1.0);
    }

    #[test]
    fn zoom_follows_the_tighter_axis() {
        assert!((ui_zoom(1920.0, 1040.0) - 1040.0 / 760.0).abs() < 1e-9);
        // tall, narrow window: width limits, so the layout never gets narrower than 960
        assert!((ui_zoom(1000.0, 1400.0) - 1000.0 / 960.0).abs() < 1e-9);
    }

    #[test]
    fn zoom_is_capped() {
        assert_eq!(ui_zoom(5120.0, 2800.0), 2.0);
    }

    #[test]
    fn open_size_is_three_quarters_of_work_area_within_limits() {
        assert_eq!(initial_size(1920.0, 1040.0), (1440.0, 780.0));
        assert_eq!(initial_size(1280.0, 672.0), (960.0, 600.0));
        // a work area below the minimum: never larger than the screen
        assert_eq!(initial_size(700.0, 500.0), (700.0, 500.0));
    }
}
