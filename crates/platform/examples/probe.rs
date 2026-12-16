use std::{thread::sleep, time::Duration};

fn main() {
    let mut p = studytracker_platform::native();
    println!("tracking_supported={}", p.tracking_supported());
    for _ in 0..10 {
        let (key, name, title) = p
            .foreground()
            .map(|a| (a.app_key, a.display_name, a.title))
            .unwrap_or_default();
        println!(
            "{key} | {name} | {title} | {:?} | {:?}",
            p.idle_ms(),
            p.screen_locked()
        );
        sleep(Duration::from_secs(1));
    }
}
