//! The small window for a call this computer carries for a game that's open in a browser. The room's
//! page opens it with `games.grim.saloon://call/<room code>#<key>`. It asks before a call runs here,
//! as any page can hold such a link, then shows it (programs/call-host/window). Closing it moves the
//! call to our servers. The engine only connects to our own site.

use tauri::{AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_saloon::{CALL_WINDOW, ask_here};

/// The room and its key, when a link asks for a call.
pub fn call_of(link: &Url) -> Option<(String, String)> {
    let asks = link.scheme() == crate::SCHEME && link.host_str() == Some("call");
    let code = link.path().trim_matches('/').to_string();
    let key = link.fragment().unwrap_or_default().to_string();
    (asks && !code.is_empty() && !key.is_empty()).then_some((code, key))
}

/// Asks about the call a link is for; false when none of them is for one.
pub fn follow(app: &AppHandle, links: &[Url]) -> bool {
    #[cfg(feature = "probe")]
    if links.iter().any(|link| link.host_str() == Some("press")) {
        press(app);
        return true;
    }
    let Some((code, key)) = links.iter().find_map(call_of) else {
        return false;
    };
    if ask_here(app, &code, &key) {
        show(app);
    }
    true
}

/// Says yes in the window as a person would, and prints what the engine had said before and has by
/// ten seconds after, for ../open.sh. No room waits for it, so the engine is soon done.
#[cfg(feature = "probe")]
fn press(app: &AppHandle) {
    let said = |app: &AppHandle| app.state::<tauri_plugin_saloon::Carrier>().said();
    println!("CALL unasked {:?}", said(app));
    if let Some(window) = app.get_webview_window(CALL_WINDOW) {
        let _ = window.eval("document.querySelector('[data-testid=\"call-run\"]').click()");
    }
    let app = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_secs(10));
        println!("CALL agreed {:?}", said(&app));
    });
}

fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(CALL_WINDOW) {
        let _ = window.unminimize();
        let _ = window.set_focus();
        return;
    }
    // Windows can't open one on the thread that all of these are called on.
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = open(&app) {
            eprintln!("the call's window didn't open: {e}");
        }
    });
}

fn open(app: &AppHandle) -> tauri::Result<()> {
    let page = WebviewUrl::App("call/index.html".into());
    let window = WebviewWindowBuilder::new(app, CALL_WINDOW, page)
        .title(format!("{}: call", crate::NAME))
        .inner_size(460.0, 760.0)
        .min_inner_size(380.0, 560.0)
        .background_color(crate::BACKGROUND);
    #[cfg(windows)]
    let window = match crate::data_folder() {
        Some(folder) => window.data_directory(folder),
        None => window,
    };
    #[cfg(target_os = "macos")]
    let window =
        window.background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled);
    window.build()?;
    #[cfg(any(windows, target_os = "macos"))]
    crate::background::over(app);
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_call_from_a_link() {
        let call = |link: &str| call_of(&Url::parse(link).unwrap());
        assert_eq!(
            call("games.grim.saloon://call/670214#a-key"),
            Some(("670214".into(), "a-key".into()))
        );
        assert_eq!(call("games.grim.saloon://call/670214"), None);
        assert_eq!(call("games.grim.saloon://call/#a-key"), None);
        assert_eq!(call("games.grim.saloon://open/670214#a-key"), None);
        assert_eq!(call("https://call/670214#a-key"), None);
    }
}
