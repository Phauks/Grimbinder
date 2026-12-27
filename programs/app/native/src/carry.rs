//! Carries a room's call on this computer (plan M197) with the engine in programs/call-host, started
//! when it's asked for and gone when the call is. Our own page asks for the game it has open; a link
//! from a browser asks for a game played there, and a small window shows that one.

use std::sync::atomic::{AtomicBool, Ordering};

use call_carrier::Carrier;
use tauri::{AppHandle, Manager, RunEvent, Runtime, State, WindowEvent, async_runtime, command};

use crate::Site;

/// The window that shows a call carried for a game in a browser (../../src/call_window.rs).
pub const CALL_WINDOW: &str = "call";

fn is_code(code: &str) -> bool {
    !code.is_empty() && code.chars().all(|c| c.is_ascii_alphanumeric())
}

/// Carries the call of a game that's open in a browser; false when that names no room.
pub fn carry_here<R: Runtime>(app: &AppHandle<R>, code: &str, key: &str) -> bool {
    let asked = is_code(code) && !key.is_empty();
    if asked {
        let site = app.state::<Site>().0;
        call_carrier::carry(app, site, code, key);
    }
    asked
}

/// Whether the engine reached the room `code`. Nothing moves until the room is told to use it.
#[command]
pub async fn carry_start<R: Runtime>(app: AppHandle<R>, code: String, key: String) -> bool {
    carry_here(&app, &code, &key) && call_carrier::reached(&app).await
}

#[command]
pub fn carry_stop(carrier: State<Carrier>) {
    carrier.stop();
}

#[command]
pub fn carry_said(carrier: State<Carrier>) -> Vec<String> {
    carrier.said()
}

#[command]
pub fn carry_awake(carrier: State<Carrier>, on: bool) {
    carrier.keep_awake(on);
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
/// closes it, for a page that can't ask. With a call in a window of its own, closing that one moves
/// it, and closing the other changes nothing.
pub fn on_event<R: Runtime>(app: &AppHandle<R>, event: &RunEvent) {
    static ASKED: AtomicBool = AtomicBool::new(false);
    let RunEvent::WindowEvent {
        label,
        event: WindowEvent::CloseRequested { api, .. },
        ..
    } = event
    else {
        return;
    };
    if label == CALL_WINDOW {
        app.state::<Carrier>().stop();
    }
    if app.get_webview_window(CALL_WINDOW).is_some() {
        return;
    }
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
