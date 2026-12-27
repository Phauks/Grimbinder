//! What each system does for the app that a web page can't. The page asks with
//! `plugin:saloon|<command>`; on Android `android/` answers, and on computers `carry.rs` and
//! `news.rs`.

#[cfg(desktop)]
mod carry;
#[cfg(desktop)]
mod links;
#[cfg(desktop)]
mod news;
#[cfg(desktop)]
mod toast;

use tauri::{
    AppHandle, Runtime,
    plugin::{Builder, TauriPlugin},
};

/// Our site, whose calls are the only ones that run here.
#[cfg(desktop)]
struct Site(&'static str);

/// Opens a link of the app's own. Windows does that itself when a notification is pressed.
#[cfg(desktop)]
#[cfg_attr(windows, allow(dead_code))]
struct Open<R: Runtime>(fn(&AppHandle<R>, &str));

/// `site` is the only one the app shows, and `news` is where a computer's notifications come from:
/// the site too, but when they're tried. `folder` is where it keeps its data, when that isn't
/// where the system wants it. `open` follows a link of the app's own.
pub fn init<R: Runtime>(
    site: &'static str,
    news: &'static str,
    folder: Option<std::path::PathBuf>,
    open: fn(&AppHandle<R>, &str),
) -> TauriPlugin<R> {
    let plugin = Builder::new("saloon");
    #[cfg(desktop)]
    let plugin = plugin
        .invoke_handler(tauri::generate_handler![
            carry::carry_asks,
            carry::carry_yes,
            carry::carry_no,
            carry::carry_start,
            carry::carry_stop,
            carry::carry_said,
            carry::carry_awake,
            carry::close_app,
            news::push_state,
            news::push_ask,
            news::push_on,
            news::push_off,
            news::push_words
        ])
        .on_event(carry::on_event);
    plugin
        .setup(move |_app, _api| {
            #[cfg(desktop)]
            {
                use tauri::Manager;
                let folder = match folder {
                    Some(folder) => folder,
                    None => _app.path().app_data_dir()?,
                };
                _app.manage(Site(site));
                _app.manage(Open(open));
                _app.manage(call_carrier::Carrier::default());
                _app.manage(std::sync::Mutex::new(links::Links::default()));
                _app.manage(news::News::read(news, folder));
                news::start(_app);
            }
            #[cfg(mobile)]
            let _ = (site, news, folder, open);
            #[cfg(target_os = "android")]
            _api.register_android_plugin("games.grim.saloon.device", "SaloonPlugin")?;
            Ok(())
        })
        .build()
}

#[cfg(desktop)]
pub use call_carrier::Carrier;
#[cfg(desktop)]
pub use carry::{CALL_WINDOW, ask_here};

/// Whether the app goes on when its window is closed, to show notifications.
#[cfg(desktop)]
pub fn stays<R: Runtime>(app: &AppHandle<R>) -> bool {
    use tauri::Manager;
    app.state::<news::News>().on()
}
