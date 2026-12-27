//! Runs the engine (../engine), which carries a room's call on this computer (plan M197), for our own
//! app (programs/app). It bundles it as `call-engine`, adds `tauri_plugin_shell` and manages a
//! `Carrier`.

use std::{collections::HashMap, sync::Mutex, time::Duration};

use serde_json::{Value, json};
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_shell::{
    ShellExt,
    process::{CommandChild, CommandEvent},
};

#[derive(Default)]
pub struct Carrier(Mutex<Engine>);

#[derive(Default)]
struct Engine {
    child: Option<CommandChild>,
    /// Something is starting it whenever it stops.
    kept: bool,
    /// What it was last asked to carry, for an engine that has to start again.
    call: Option<Value>,
    /// Its last word of each type.
    said: HashMap<String, String>,
    /// The computer may fall asleep during a call.
    sleeps: bool,
}

impl Engine {
    fn tell(&mut self, command: &Value) {
        if let Some(child) = &mut self.child
            && let Err(e) = child.write(format!("{command}\n").as_bytes())
        {
            eprintln!("the engine didn't hear: {e}");
        }
    }

    /// No more call: the engine ends, as it does once nobody can talk to it.
    fn let_go(&mut self) {
        self.call = None;
        self.child = None;
        self.said.remove("figures");
    }

    fn hear(&mut self, line: &str) {
        let Ok(event) = serde_json::from_str::<Value>(line) else {
            return;
        };
        // The room is done with this computer.
        if matches!(event["status"].as_str(), Some("ended" | "outdated")) {
            self.let_go();
        }
        let kind = event["type"].as_str().unwrap_or_default().to_string();
        // A line on its way as the call ended would show people in it for good.
        if kind == "figures" && self.call.is_none() {
            return;
        }
        self.said.insert(kind, line.to_string());
    }

    fn status(&self) -> Option<String> {
        let event: Value = serde_json::from_str(self.said.get("status")?).ok()?;
        event["status"].as_str().map(String::from)
    }
}

impl Carrier {
    /// Whether the computer stays awake during a call, which it does until this says otherwise.
    pub fn keep_awake(&self, on: bool) {
        let mut engine = self.0.lock().unwrap();
        engine.sleeps = !on;
        engine.tell(&json!({ "do": "awake", "on": on }));
    }

    /// The engine's last word of each type (../engine/main.go).
    pub fn said(&self) -> Vec<String> {
        self.0.lock().unwrap().said.values().cloned().collect()
    }

    /// Whether this computer has a room's call to carry, or is on its way to one.
    pub fn carrying(&self) -> bool {
        self.0.lock().unwrap().call.is_some()
    }

    /// Whether the room's call runs here now.
    pub fn hosting(&self) -> bool {
        let engine = self.0.lock().unwrap();
        engine.call.is_some() && engine.status().as_deref() == Some("hosting")
    }

    /// Leaves the room, which moves the call to our servers at once.
    pub fn stop(&self) {
        let mut engine = self.0.lock().unwrap();
        engine.tell(&json!({ "do": "stop" }));
        engine.let_go();
        let idle = json!({ "type": "status", "status": "idle" });
        engine.said.insert("status".into(), idle.to_string());
    }
}

/// Carries the call of the room `code` on `site`, in place of any other.
pub fn carry<R: Runtime>(app: &AppHandle<R>, site: &'static str, code: &str, key: &str) {
    let call = json!({ "do": "host", "site": site, "code": code, "key": key });
    {
        let carrier = app.state::<Carrier>();
        let mut engine = carrier.0.lock().unwrap();
        engine.said.remove("status");
        engine.tell(&call);
        engine.call = Some(call);
    }
    keep(app, site);
}

/// Whether the engine reached its room, once it has or it's plain that it won't.
pub async fn reached<R: Runtime>(app: &AppHandle<R>) -> bool {
    for _ in 0..75 {
        let status = app.state::<Carrier>().0.lock().unwrap().status();
        match status.as_deref() {
            Some("connected" | "hosting") => return true,
            Some("ended" | "outdated") => return false,
            _ => wait(Duration::from_millis(200)).await,
        }
    }
    app.state::<Carrier>().stop();
    false
}

/// Starts the engine, and starts it again if it stops while it's still wanted.
fn keep<R: Runtime>(app: &AppHandle<R>, site: &'static str) {
    if std::mem::replace(&mut app.state::<Carrier>().0.lock().unwrap().kept, true) {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        loop {
            match app.shell().sidecar("call-engine").and_then(|c| c.spawn()) {
                Err(e) => eprintln!("the engine didn't start: {e}"),
                Ok((mut events, child)) => {
                    {
                        let carrier = app.state::<Carrier>();
                        let mut engine = carrier.0.lock().unwrap();
                        engine.child = Some(child);
                        engine.tell(&json!({ "do": "speed", "site": site }));
                        if engine.sleeps {
                            engine.tell(&json!({ "do": "awake", "on": false }));
                        }
                        if let Some(call) = engine.call.clone() {
                            engine.tell(&call);
                        } else {
                            engine.child = None; // stopped before it had started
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
                }
            }
            {
                let carrier = app.state::<Carrier>();
                let mut engine = carrier.0.lock().unwrap();
                engine.child = None;
                engine.kept = engine.call.is_some();
                if !engine.kept {
                    return;
                }
            }
            wait(Duration::from_secs(1)).await;
        }
    });
}

async fn wait(time: Duration) {
    let _ = tauri::async_runtime::spawn_blocking(move || std::thread::sleep(time)).await;
}

fn heard<R: Runtime>(app: &AppHandle<R>, line: &[u8]) {
    let line = String::from_utf8_lossy(line);
    app.state::<Carrier>().0.lock().unwrap().hear(line.trim());
}

#[cfg(test)]
mod tests {
    use super::*;

    fn carrying() -> Engine {
        Engine {
            call: Some(json!({ "do": "host" })),
            ..Engine::default()
        }
    }

    #[test]
    fn remembers_the_last_word_of_each_type() {
        let mut engine = carrying();
        engine.hear(r#"{"type":"status","status":"connecting"}"#);
        engine.hear(r#"{"type":"status","status":"hosting"}"#);
        engine.hear(r#"{"type":"speed","up":7}"#);
        assert_eq!(engine.status().as_deref(), Some("hosting"));
        engine.hear("not one of its lines");
        assert_eq!(engine.said.len(), 2);
        assert!(engine.call.is_some());
    }

    #[test]
    fn forgets_the_call_once_the_room_lets_it_go() {
        for last in ["ended", "outdated"] {
            let mut engine = carrying();
            engine.hear(&json!({ "type": "status", "status": last }).to_string());
            assert_eq!(engine.call, None);
            assert_eq!(engine.status().as_deref(), Some(last));
        }
    }

    #[test]
    fn keeps_no_figures_of_a_call_that_ended() {
        let mut engine = carrying();
        engine.hear(r#"{"type":"figures","people":3}"#);
        assert!(engine.said.contains_key("figures"));
        engine.let_go();
        engine.hear(r#"{"type":"figures","people":3}"#);
        assert!(!engine.said.contains_key("figures"));
    }
}
