//! Notifications on a computer. No web engine there has Web Push, so the app holds a line of its own
//! open to our site while it runs (worker/app-line.ts), and shows what comes. The site's address
//! for this computer is that line's: the SHA-256 of a secret only this app has.

use std::{
    fs, io,
    path::PathBuf,
    sync::Mutex,
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use futures_util::{SinkExt, StreamExt};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use tauri::{AppHandle, Manager, Runtime, State, async_runtime, command};
use tokio::{
    sync::{mpsc, watch},
    time::{MissedTickBehavior, interval, sleep, timeout},
};
use tokio_tungstenite::{
    connect_async,
    tungstenite::{Message, client::IntoClientRequest, http::HeaderValue},
};

use crate::toast;

/// How often the line is tried. Cloudflare answers without waking anything.
const PING: Duration = Duration::from_secs(45);
const FIRST_WAIT: Duration = Duration::from_secs(5);
const LONGEST_WAIT: Duration = Duration::from_secs(300);

type Failure = Box<dyn std::error::Error + Send + Sync>;

/// What this computer keeps. Without `secret`, notifications are off.
#[derive(Default, Serialize, Deserialize)]
struct Kept {
    secret: Option<String>,
    /// Said in every notification instead of its own words (Streamer mode).
    title: Option<String>,
    body: Option<String>,
}

pub struct News {
    site: &'static str,
    file: PathBuf,
    kept: Mutex<Kept>,
    line: Mutex<Option<Line>>,
}

struct Line {
    /// Dropped or told, the line closes; told, the site forgets its address too.
    off: mpsc::Sender<()>,
    open: watch::Receiver<bool>,
}

/// As the site is told, in the same words as Android's (`SaloonPlugin.kt`).
#[derive(Serialize)]
pub struct Answer {
    /// Neither Windows nor a Mac lets an app ask. A Mac asks by itself at the first one.
    permission: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    address: Option<Address>,
}

#[derive(Serialize)]
struct Address {
    endpoint: String,
}

/// One piece of news as `AppLine` sends it.
#[derive(Deserialize)]
struct Told {
    id: u64,
    news: Shown,
}

/// `appPush` in src/lib/core/protocol/push/shown.ts, and `to`, the account it is for.
#[derive(Deserialize)]
struct Shown {
    title: String,
    body: String,
    tag: String,
    open: String,
    at: Option<i64>,
    to: Option<String>,
}

impl News {
    pub fn read(site: &'static str, folder: PathBuf) -> Self {
        let file = folder.join("news.json");
        let kept = fs::read(&file)
            .ok()
            .and_then(|kept| serde_json::from_slice(&kept).ok());
        Self {
            site,
            file,
            kept: Mutex::new(kept.unwrap_or_default()),
            line: Mutex::default(),
        }
    }

    /// Whether this computer gets notifications, so the app goes on when its window is closed.
    pub fn on(&self) -> bool {
        self.kept.lock().unwrap().secret.is_some()
    }

    fn keep(&self, change: impl FnOnce(&mut Kept)) -> io::Result<()> {
        let mut kept = self.kept.lock().unwrap();
        change(&mut kept);
        if let Some(folder) = self.file.parent() {
            fs::create_dir_all(folder)?;
        }
        fs::write(&self.file, serde_json::to_vec(&*kept)?)
    }

    fn answer(&self) -> Answer {
        let kept = self.kept.lock().unwrap();
        Answer {
            permission: "granted",
            address: kept.secret.as_ref().map(|secret| Address {
                endpoint: address(self.site, secret),
            }),
        }
    }
}

fn address(site: &str, secret: &str) -> String {
    format!("{site}/api/app/line/{}", hex(&Sha256::digest(secret)))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn new_secret() -> Result<String, getrandom::Error> {
    let mut bytes = [0; 32];
    getrandom::fill(&mut bytes)?;
    Ok(hex(&bytes))
}

/// Opens the line of an app that had notifications on when it last closed.
pub fn start<R: Runtime>(app: &AppHandle<R>) {
    let news = app.state::<News>();
    let Some(secret) = news.kept.lock().unwrap().secret.clone() else {
        return;
    };
    let mut line = news.line.lock().unwrap();
    if line.is_some() {
        return;
    }
    let (off, told_off) = mpsc::channel(1);
    let (opened, open) = watch::channel(false);
    let mine = app.clone();
    async_runtime::spawn(async move { hold(&mine, &secret, told_off, opened).await });
    *line = Some(Line { off, open });
}

/// Holds the line open until it's told off, and opens it again whenever it breaks.
async fn hold<R: Runtime>(
    app: &AppHandle<R>,
    secret: &str,
    mut off: mpsc::Receiver<()>,
    opened: watch::Sender<bool>,
) {
    let mut wait = FIRST_WAIT;
    loop {
        match listen(app, secret, &mut off, &opened).await {
            Ok(()) => return,
            Err(e) => eprintln!("the line for notifications closed: {e}"),
        }
        if opened.send_replace(false) {
            wait = FIRST_WAIT;
        }
        // Not all at the same moment after a deploy, which closes every line.
        let spread = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map_or(0, |now| u64::from(now.subsec_millis()) * 5);
        tokio::select! {
            () = sleep(wait + Duration::from_millis(spread)) => {}
            _ = off.recv() => return,
        }
        wait = (wait * 2).min(LONGEST_WAIT);
    }
}

/// Shows what comes. Ends well only when it's told off.
async fn listen<R: Runtime>(
    app: &AppHandle<R>,
    secret: &str,
    off: &mut mpsc::Receiver<()>,
    opened: &watch::Sender<bool>,
) -> Result<(), Failure> {
    let site = app.state::<News>().site;
    let mut request = address(site, secret)
        .replacen("http", "ws", 1)
        .into_client_request()?;
    let proof = HeaderValue::from_str(&format!("Bearer {secret}"))?;
    request.headers_mut().insert("Authorization", proof);
    let (mut line, _) = timeout(PING, connect_async(request)).await??;
    opened.send_replace(true);
    let mut ping = interval(PING);
    ping.set_missed_tick_behavior(MissedTickBehavior::Delay);
    let mut heard = true;
    loop {
        tokio::select! {
            message = line.next() => {
                heard = true;
                match message.ok_or("it ended")?? {
                    Message::Text(text) => {
                        let told: Told = serde_json::from_str(&text)?;
                        show(app, told.news);
                        line.send(Message::text(told.id.to_string())).await?;
                    }
                    Message::Close(_) => return Err("the site closed it".into()),
                    _ => {}
                }
            }
            _ = ping.tick() => {
                // The computer slept, or its internet went away.
                if !std::mem::replace(&mut heard, false) {
                    return Err("nobody answered".into());
                }
                line.send(Message::Ping(Vec::new().into())).await?;
            }
            told = off.recv() => {
                if told.is_some() {
                    line.send(Message::text("off")).await?;
                }
                return Ok(line.close(None).await?);
            }
        }
    }
}

fn show<R: Runtime>(app: &AppHandle<R>, news: Shown) {
    let id = &app.config().identifier;
    let (title, body) = {
        let kept = app.state::<News>();
        let kept = kept.kept.lock().unwrap();
        (kept.title.clone(), kept.body.clone())
    };
    toast::show(
        app,
        toast::Toast {
            link: link(id, &news),
            body: body.unwrap_or_else(|| with_time(&news)),
            title: title.unwrap_or(news.title),
            tag: news.tag,
        },
    );
}

/// A link of the app's own (src/lib.rs): the page, and the account the news is for.
fn link(scheme: &str, news: &Shown) -> String {
    let page = if news.open.starts_with('/') {
        &news.open
    } else {
        "/"
    };
    let whose = news.to.as_deref().filter(|to| !to.is_empty());
    format!("{scheme}://{}{page}", whose.unwrap_or("open"))
}

/// The Worker doesn't know this computer's time zone.
fn with_time(news: &Shown) -> String {
    let at = news.at.and_then(chrono::DateTime::from_timestamp_millis);
    let Some(at) = at else {
        return news.body.clone();
    };
    let when = at.with_timezone(&chrono::Local);
    news.body
        .replace("{when}", &when.format("%a, %B %-d at %-I:%M %p").to_string())
}

#[command]
pub fn push_state(news: State<News>) -> Answer {
    news.answer()
}

/// Nothing to ask here: see `Answer`.
#[command]
pub fn push_ask(news: State<News>) -> Answer {
    news.answer()
}

/// Answers once the line has opened, as the site takes an address no app ever opened for gone.
#[command]
pub async fn push_on<R: Runtime>(app: AppHandle<R>) -> Result<Answer, String> {
    let news = app.state::<News>();
    if !news.on() {
        let secret = new_secret().map_err(|e| e.to_string())?;
        news.keep(|kept| kept.secret = Some(secret))
            .map_err(|e| e.to_string())?;
    }
    start(&app);
    let open = news.line.lock().unwrap().as_ref().map(|l| l.open.clone());
    let mut open = open.ok_or("no line")?;
    if !matches!(
        timeout(Duration::from_secs(15), open.wait_for(|open| *open)).await,
        Ok(Ok(_))
    ) {
        push_off(app.clone());
        return Err("the site didn't answer".into());
    }
    toast::ready(&app);
    Ok(news.answer())
}

#[command]
pub fn push_off<R: Runtime>(app: AppHandle<R>) {
    let news = app.state::<News>();
    if let Some(line) = news.line.lock().unwrap().take() {
        let _ = line.off.try_send(());
    }
    if let Err(e) = news.keep(|kept| kept.secret = None) {
        eprintln!("notifications are off only until the app opens again: {e}");
    }
}

#[command]
pub fn push_words(
    news: State<News>,
    title: Option<String>,
    body: Option<String>,
) -> Result<(), String> {
    news.keep(|kept| (kept.title, kept.body) = (title, body))
        .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn news(open: &str, to: Option<&str>) -> Shown {
        Shown {
            title: "Fog night".into(),
            body: "Starts {when}".into(),
            tag: "t".into(),
            open: open.into(),
            at: None,
            to: to.map(String::from),
        }
    }

    #[test]
    fn the_address_is_made_from_the_secret() {
        // The same as worker/app-line.ts works out.
        assert_eq!(
            address("https://example.com", "abc"),
            "https://example.com/api/app/line/ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
        assert_ne!(new_secret().unwrap(), new_secret().unwrap());
    }

    #[test]
    fn a_press_opens_the_page_for_the_account_it_was_for() {
        let to = |open, whose| link("app", &news(open, whose));
        assert_eq!(to("/play", None), "app://open/play");
        assert_eq!(to("/play", Some("")), "app://open/play");
        assert_eq!(to("/play#x", Some("dana")), "app://dana/play#x");
        assert_eq!(to("https://example.com", None), "app://open/");
    }

    #[test]
    fn says_a_time_as_this_computer_does() {
        assert_eq!(with_time(&news("/", None)), "Starts {when}");
        let at = Some(1_798_310_400_000);
        let said = with_time(&Shown {
            at,
            ..news("/", None)
        });
        assert!(said.contains("December 2") && said.ends_with('M'), "{said}");
    }

    #[test]
    fn keeps_whether_it_is_on() {
        let folder = std::env::temp_dir().join(format!("saloon-news-{}", std::process::id()));
        let _ = fs::remove_dir_all(&folder);
        let first = News::read("https://x", folder.clone());
        assert!(!first.on());
        first.keep(|kept| kept.secret = Some("abc".into())).unwrap();
        let again = News::read("https://x", folder.clone());
        assert!(again.on() && again.answer().address.is_some());
        fs::remove_dir_all(folder).unwrap();
    }
}
