//! Runs the engine (../engine), which carries a room's call on this computer (plan M197), for the
//! call host program (../app) and for our own app (programs/app). Both bundle it as `call-engine`,
//! add `tauri_plugin_shell` and manage a `Carrier`.

use std::{collections::HashMap, sync::Mutex, time::Duration};

use serde_json::{Value, json};
use tauri::{AppHandle, Emitter, Manager, Runtime};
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
    /// It runs without a call too.
    always: bool,
    /// What it was last asked to carry, for an engine that has to start again.
    call: Option<Value>,
    /// Its last word of each type, for a page that opens after it was said.
    said: HashMap<String, String>,
}

impl Engine {
    fn tell(&mut self, command: &Value) {
        if let Some(child) = &mut self.child
            && let Err(e) = child.write(format!("{command}\n").as_bytes())
        {
            eprintln!("the engine didn't hear: {e}");
        }
    }

    /// No more call: an engine that starts again leaves the room alone, and one kept only for the
    /// call ends, as it does once nobody can talk to it.
    fn let_go(&mut self) {
        self.call = None;
        if !self.always {
            self.child = None;
        }
    }

    /// Notes a line of the engine's; false when it isn't one.
    fn hear(&mut self, line: &str) -> bool {
        let Ok(event) = serde_json::from_str::<Value>(line) else {
            return false;
        };
        // The room is done with this computer.
        if matches!(event["status"].as_str(), Some("ended" | "outdated")) {
            self.let_go();
        }
        let kind = event["type"].as_str().unwrap_or_default().to_string();
        self.said.insert(kind, line.to_string());
        true
    }

    fn status(&self) -> Option<String> {
        let event: Value = serde_json::from_str(self.said.get("status")?).ok()?;
        event["status"].as_str().map(String::from)
    }
}

impl Carrier {
    /// Asks the engine for something its input takes (../engine/main.go) other than a call.
    pub fn tell(&self, command: &Value) {
        self.0.lock().unwrap().tell(command);
    }

    /// What the engine said before anyone was there to hear it.
    pub fn said(&self) -> Vec<String> {
        self.0.lock().unwrap().said.values().cloned().collect()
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
    }
}

/// Starts the engine now, and keeps it running with or without a call.
pub fn run<R: Runtime>(app: &AppHandle<R>, site: &'static str) {
    app.state::<Carrier>().0.lock().unwrap().always = true;
    keep(app, site);
}

/// Carries the call of the room `code` on `from`, in place of any other.
pub fn carry<R: Runtime>(
    app: &AppHandle<R>,
    site: &'static str,
    from: &str,
    code: &str,
    key: &str,
) {
    let call = json!({ "do": "host", "site": from, "code": code, "key": key });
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
                        if let Some(call) = engine.call.clone() {
                            engine.tell(&call);
                        } else if !engine.always {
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
                engine.kept = engine.always || engine.call.is_some();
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
    let line = String::from_utf8_lossy(line).trim().to_string();
    if app.state::<Carrier>().0.lock().unwrap().hear(&line) {
        let _ = app.emit("engine", line);
    }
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
        assert!(engine.hear(r#"{"type":"status","status":"connecting"}"#));
        assert!(engine.hear(r#"{"type":"status","status":"hosting"}"#));
        assert!(engine.hear(r#"{"type":"speed","up":7}"#));
        assert_eq!(engine.status().as_deref(), Some("hosting"));
        assert_eq!(engine.said.len(), 2);
        assert!(engine.call.is_some());
        assert!(!engine.hear("not one of its lines"));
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
}
