//! What each system does for the app that a web page can't. The page asks with
//! `plugin:saloon|<command>`; on Android, `android/` answers.

use tauri::{
    Runtime,
    plugin::{Builder, TauriPlugin},
};

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("saloon")
        .setup(|_app, _api| {
            #[cfg(target_os = "android")]
            _api.register_android_plugin("games.grim.saloon.device", "SaloonPlugin")?;
            Ok(())
        })
        .build()
}
