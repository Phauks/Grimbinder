//! Carries a room's call on this computer (plan M197) with the call host program's own engine
//! (programs/call-host), started when the page asks and gone when the call is.

use std::sync::atomic::{AtomicBool, Ordering};

use call_carrier::Carrier;
use tauri::{AppHandle, Manager, RunEvent, Runtime, State, WindowEvent, async_runtime, command};

use crate::Site;

/// Whether the engine reached the room `code`. Nothing moves until the room is told to use it.
#[command]
pub async fn carry_start<R: Runtime>(app: AppHandle<R>, code: String, key: String) -> bool {
    if code.is_empty() || !code.chars().all(|c| c.is_ascii_alphanumeric()) {
        return false;
    }
    let site = app.state::<Site>().0;
    call_carrier::carry(&app, site, site, &code, &key);
    call_carrier::reached(&app).await
}

#[command]
pub fn carry_stop(carrier: State<Carrier>) {
    carrier.stop();
}

/// The person closed the window and then said yes to ending the call here. The app ends with its
/// window, unless it stays for notifications.
#[command]
pub fn close_app<R: Runtime>(app: AppHandle<R>) {
    app.state::<Carrier>().stop();
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.destroy();
    }
}

/// Closing the window would move a call that runs here, so the page asks first. A second try
/// closes it, for a page that can't ask.
pub fn on_event<R: Runtime>(app: &AppHandle<R>, event: &RunEvent) {
    static ASKED: AtomicBool = AtomicBool::new(false);
    let RunEvent::WindowEvent {
        event: WindowEvent::CloseRequested { api, .. },
        ..
    } = event
    else {
        return;
    };
    if !app.state::<Carrier>().hosting() || ASKED.swap(true, Ordering::Relaxed) {
        return;
    }
    api.prevent_close();
    let app = app.clone();
    async_runtime::spawn_blocking(move || {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.eval("if (dispatchEvent(new CustomEvent('saloon-close', { cancelable: true }))) __TAURI_INTERNALS__.invoke('plugin:saloon|close_app')");
        }
        std::thread::sleep(std::time::Duration::from_secs(10));
        ASKED.store(false, Ordering::Relaxed);
    });
}
