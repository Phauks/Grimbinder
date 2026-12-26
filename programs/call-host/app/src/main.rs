//! The window of the program that carries a room's call on the Storyteller's own computer (plan
//! M197). The app's web page opens it with a link; it runs the engine (../engine), which does the
//! work, and passes what the two say between the engine and the window's page (../window).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use call_carrier::Carrier;
use serde_json::json;
use tauri::{AppHandle, Manager, State, Url};
use tauri_plugin_deep_link::DeepLinkExt;

/// The only site whose calls run here: any web page could open a link to this program.
const SITE: &str = "https://themidnightsaloon.com"; // brand: site

/// What the page asks: `stop`, `awake` with `on`, or `speed`.
#[tauri::command]
fn tell(engine: State<Carrier>, what: &str, on: bool) {
    match what {
        "stop" => engine.stop(),
        _ => engine.tell(&json!({ "do": what, "on": on, "site": SITE })),
    }
}

/// What the engine said before the page was there to hear it.
#[tauri::command]
fn said(engine: State<Carrier>) -> Vec<String> {
    engine.said()
}

#[derive(Debug, PartialEq)]
struct Call {
    site: String,
    code: String,
    key: String,
}

/// The call a link asks for: `grim-games-host://call/<room code>#<key>`. Builds for developers
/// also take `?site=http://localhost:8787`.
fn call_of(link: &Url) -> Option<Call> {
    if link.host_str() != Some("call") {
        return None;
    }
    let site = link
        .query_pairs()
        .find(|(name, _)| cfg!(debug_assertions) && name == "site")
        .map_or(SITE.to_string(), |(_, site)| site.into_owned());
    let code = link.path().trim_matches('/').to_string();
    let key = link.fragment()?.to_string();
    (!code.is_empty() && !key.is_empty()).then_some(Call { site, code, key })
}

fn open(app: &AppHandle, links: &[Url]) {
    show(app);
    if let Some(call) = links.iter().find_map(call_of) {
        call_carrier::carry(app, SITE, &call.site, &call.code, &call.key);
    }
}

fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn main() {
    tauri::Builder::default()
        // First, so a second copy hands its link to this one before doing anything.
        .plugin(tauri_plugin_single_instance::init(|app, _, _| show(app)))
        .plugin(tauri_plugin_deep_link::init())
        .plugin(tauri_plugin_shell::init())
        .manage(Carrier::default())
        .invoke_handler(tauri::generate_handler![tell, said])
        .setup(|app| {
            let handle = app.handle().clone();
            // Installers do this; an AppImage and a developer's build have none.
            #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
            if let Err(e) = app.deep_link().register_all() {
                eprintln!("links won't open this program: {e}");
            }
            call_carrier::run(&handle, SITE);
            if let Some(links) = app.deep_link().get_current()? {
                open(&handle, &links);
            }
            app.deep_link()
                .on_open_url(move |event| open(&handle, &event.urls()));
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the window didn't open");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn call(link: &str) -> Option<Call> {
        call_of(&Url::parse(link).unwrap())
    }

    #[test]
    fn reads_the_call_from_a_link() {
        let asked = call("grim-games-host://call/670214#a-key").unwrap();
        assert_eq!(asked.site, SITE);
        assert_eq!(asked.code, "670214");
        assert_eq!(asked.key, "a-key");
    }

    #[test]
    fn leaves_other_links_alone() {
        assert_eq!(call("grim-games-host://call/670214"), None);
        assert_eq!(call("grim-games-host://call/#a-key"), None);
        assert_eq!(call("grim-games-host://settings/670214#a-key"), None);
    }

    #[test]
    fn only_a_developers_build_takes_another_site() {
        let asked = call("grim-games-host://call/670214?site=http://localhost:8787#a-key").unwrap();
        let site = if cfg!(debug_assertions) {
            "http://localhost:8787"
        } else {
            SITE
        };
        assert_eq!(asked.site, site);
    }
}
