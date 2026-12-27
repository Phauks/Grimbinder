//! Closing the window ends the page, and a call in it. With notifications on, the app itself goes
//! on without one: on a Mac in the Dock, as its apps do, and on Windows as an icon by the clock,
//! there while there's no window. Quit ends it. On Linux closing the window ends the app, as not
//! every desktop there has a place for such an icon.

use tauri::{AppHandle, RunEvent};

pub fn on_event(app: &AppHandle, event: &RunEvent) {
    match event {
        // No code: the last window closed, and nobody asked the app to quit.
        RunEvent::ExitRequested {
            code: None, api, ..
        } if tauri_plugin_saloon::stays(app) => {
            api.prevent_exit();
            #[cfg(windows)]
            if let Err(e) = tray::show(app) {
                eprintln!("no icon by the clock, so the app ends: {e}");
                app.exit(0);
            }
        }
        #[cfg(target_os = "macos")]
        RunEvent::Reopen {
            has_visible_windows: false,
            ..
        } => crate::show(app),
        _ => {}
    }
}

/// The window is back.
pub fn over(_app: &AppHandle) {
    #[cfg(windows)]
    _app.remove_tray_by_id(tray::ID);
}

#[cfg(windows)]
mod tray {
    use tauri::{
        AppHandle,
        menu::{Menu, MenuItem},
        tray::{MouseButton, TrayIconBuilder, TrayIconEvent},
    };

    pub const ID: &str = "background";

    pub fn show(app: &AppHandle) -> tauri::Result<()> {
        let item = |id, words| MenuItem::with_id(app, id, words, true, None::<&str>);
        let menu = Menu::with_items(app, &[&item("open", "Open")?, &item("quit", "Quit")?])?;
        let tray = TrayIconBuilder::with_id(ID)
            .tooltip(format!("{}, on for notifications", crate::NAME))
            .menu(&menu)
            .show_menu_on_left_click(false)
            .on_menu_event(|app, event| match event.id().as_ref() {
                "quit" => app.exit(0),
                _ => crate::show(app),
            })
            .on_tray_icon_event(|tray, event| {
                if let TrayIconEvent::Click {
                    button: MouseButton::Left,
                    ..
                } = event
                {
                    crate::show(tray.app_handle());
                }
            });
        match app.default_window_icon() {
            Some(icon) => tray.icon(icon.clone()),
            None => tray,
        }
        .build(app)?;
        Ok(())
    }
}
