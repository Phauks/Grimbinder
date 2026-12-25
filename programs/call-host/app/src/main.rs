//! The window of the program that carries a room's call on the Storyteller's own computer (plan
//! M197). The app's web page opens it with a link; it runs the engine (../engine), which does the
//! work, and passes what the two say between the engine and the window's page (../window).

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::{collections::HashMap, sync::Mutex, time::Duration};

use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Manager, State, Url};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_shell::{
    ShellExt,
    process::{CommandChild, CommandEvent},
};

/// The only site whose calls run here: any web page could open a link to this program.
const SITE: &str = "https://themidnightsaloon.com"; // brand: site

#[derive(Default)]
struct Engine {
    child: Option<CommandChild>,
    /// What it was last asked to carry, for an engine that has to start again.
    call: Option<Value>,
    /// Its last word of each type, for a page that opens after it was said.
    said: HashMap<String, String>,
}

type Shared = Mutex<Engine>;

impl Engine {
    fn tell(&mut self, command: &Value) {
        if let Some(child) = &mut self.child
            && let Err(e) = child.write(format!("{command}\n").as_bytes())
        {
            eprintln!("the engine didn't hear: {e}");
        }
    }
}

/// What the page asks: `stop`, `awake` with `on`, or `speed`.
#[tauri::command]
fn tell(engine: State<Shared>, what: &str, on: bool) {
    let mut engine = engine.lock().unwrap();
    if what == "stop" {
        engine.call = None;
    }
    engine.tell(&json!({ "do": what, "on": on, "site": SITE }));
}

/// What the engine said before the page was there to hear it.
#[tauri::command]
fn said(engine: State<Shared>) -> Vec<String> {
    engine.lock().unwrap().said.values().cloned().collect()
}

/// Starts the engine, and starts it again if it ever stops.
fn run_engine(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        loop {
            match app.shell().sidecar("call-engine").and_then(|c| c.spawn()) {
                Err(e) => eprintln!("the engine didn't start: {e}"),
                Ok((mut events, child)) => {
                    {
                        let shared = app.state::<Shared>();
                        let mut engine = shared.lock().unwrap();
                        engine.child = Some(child);
                        engine.tell(&json!({ "do": "speed", "site": SITE }));
                        if let Some(call) = engine.call.clone() {
                            engine.tell(&call);
                        }
                    }
                    while let Some(event) = events.recv().await {
                        match event {
                            CommandEvent::Stdout(line) => heard(&app, &line),
                            CommandEvent::Stderr(line) => {
                                eprintln!("{}", String::from_utf8_lossy(&line).trim_end())
                            }
                            _ => {}
                        }
                    }
                    app.state::<Shared>().lock().unwrap().child = None;
                }
            }
            wait(Duration::from_secs(1)).await;
        }
    });
}

async fn wait(time: Duration) {
    let _ = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(time)).await;
}

fn heard(app: &AppHandle, line: &[u8]) {
    let line = String::from_utf8_lossy(line).trim().to_string();
    let Ok(event) = serde_json::from_str::<Value>(&line) else {
        return;
    };
    let shared = app.state::<Shared>();
    let mut engine = shared.lock().unwrap();
    // The room is done with this computer: an engine that starts again leaves it alone.
    if matches!(event["status"].as_str(), Some("ended" | "outdated")) {
        engine.call = None;
    }
    let kind = event["type"].as_str().unwrap_or_default().to_string();
    engine.said.insert(kind, line.clone());
    drop(engine);
    let _ = app.emit("engine", line);
}

/// The call a link asks for: `grim-games-host://call/<room code>#<key>`. Builds for developers
/// also take `?site=http://localhost:8787`.
fn call_of(link: &Url) -> Option<Value> {
    if link.host_str() != Some("call") {
        return None;
    }
    let site = link
        .query_pairs()
        .find(|(name, _)| cfg!(debug_assertions) && name == "site")
        .map_or(SITE.to_string(), |(_, site)| site.into_owned());
    let code = link.path().trim_matches('/');
    let key = link.fragment()?;
    (!code.is_empty() && !key.is_empty())
        .then(|| json!({ "do": "host", "site": site, "code": code, "key": key }))
}

fn open(app: &AppHandle, links: &[Url]) {
    show(app);
    if let Some(call) = links.iter().find_map(call_of) {
        let shared = app.state::<Shared>();
        let mut engine = shared.lock().unwrap();
        engine.tell(&call);
        engine.call = Some(call);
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
        .manage(Shared::default())
        .invoke_handler(tauri::generate_handler![tell, said])
        .setup(|app| {
            let handle = app.handle().clone();
            // Installers do this; an AppImage and a developer's build have none.
            #[cfg(any(target_os = "linux", all(debug_assertions, windows)))]
            if let Err(e) = app.deep_link().register_all() {
                eprintln!("links won't open this program: {e}");
            }
            run_engine(handle.clone());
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

    fn call(link: &str) -> Option<Value> {
        call_of(&Url::parse(link).unwrap())
    }

    #[test]
    fn reads_the_call_from_a_link() {
        let asked = call("grim-games-host://call/670214#a-key").unwrap();
        assert_eq!(asked["site"], SITE);
        assert_eq!(asked["code"], "670214");
        assert_eq!(asked["key"], "a-key");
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
        let site = if cfg!(debug_assertions) { "http://localhost:8787" } else { SITE };
        assert_eq!(asked["site"], site);
    }
}
