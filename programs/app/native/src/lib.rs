//! What each system does for the app that a web page can't. The page asks with
//! `plugin:saloon|<command>`; on Android `android/` answers, and on computers `carry.rs`.

#[cfg(desktop)]
mod carry;

use tauri::{
    Runtime,
    plugin::{Builder, TauriPlugin},
};

/// `site` is the only one the app shows.
pub fn init<R: Runtime>(site: &'static str) -> TauriPlugin<R> {
    let plugin = Builder::new("saloon");
    #[cfg(desktop)]
    let plugin = plugin
        .invoke_handler(tauri::generate_handler![
            carry::carry_start,
            carry::carry_stop,
            carry::close_app
        ])
        .on_event(carry::on_event);
    plugin
        .setup(move |_app, _api| {
            #[cfg(desktop)]
            {
                use tauri::Manager;
                _app.manage(carry::Site(site));
                _app.manage(call_carrier::Carrier::default());
            }
            #[cfg(mobile)]
            let _ = site;
            #[cfg(target_os = "android")]
            _api.register_android_plugin("games.grim.saloon.device", "SaloonPlugin")?;
            Ok(())
        })
        .build()
}
