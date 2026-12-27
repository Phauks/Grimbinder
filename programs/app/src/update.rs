//! Keeps the app up to date on Windows and Mac: a newer version is fetched while the app is open
//! and put in its place when it's closed, so nothing asks and no game is interrupted. Our server
//! signs each one (worker/app-files.ts), and the updater installs nothing else. The site itself is
//! always the newest, so this is only for the window around it.

use std::sync::Mutex;

use tauri::{AppHandle, Manager, RunEvent};
use tauri_plugin_updater::{Update, UpdaterExt};

/// A newer version, checked and waiting for the app to close.
#[derive(Default)]
pub struct Waiting(Mutex<Option<(Update, Vec<u8>)>>);

pub fn fetch(app: &AppHandle) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = newer(&app).await {
            eprintln!("no update: {e}");
        }
    });
}

async fn newer(app: &AppHandle) -> tauri_plugin_updater::Result<()> {
    let updater = app.updater_builder().restart_after_install(false);
    #[cfg(windows)]
    let updater = match crate::portable() {
        Some(folder) => {
            crate::swap::tidy(&folder);
            updater.target("windows-zip")
        }
        None => updater,
    };
    let updater = updater.build()?;
    if let Some(update) = updater.check().await? {
        let bytes = update.download(|_, _| {}, || {}).await?;
        *app.state::<Waiting>().0.lock().unwrap() = Some((update, bytes));
    }
    Ok(())
}

fn put(update: &Update, bytes: &[u8]) -> Result<(), Box<dyn std::error::Error>> {
    #[cfg(windows)]
    if let Some(folder) = crate::portable() {
        // `download` has checked the signature.
        return Ok(crate::swap::swap(&folder, bytes)?);
    }
    Ok(update.install(bytes)?)
}

pub fn on_event(app: &AppHandle, event: &RunEvent) {
    if let RunEvent::Exit = event
        && let Some((update, bytes)) = app.state::<Waiting>().0.lock().unwrap().take()
        && let Err(e) = put(&update, &bytes)
    {
        eprintln!("the update didn't install: {e}");
    }
}
