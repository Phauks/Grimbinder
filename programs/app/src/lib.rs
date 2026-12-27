//! The app for Android, iPhone, Windows, Mac and Linux: our site in a window of its own, in each
//! system's own web engine, with what a web page can't do by itself in `../native`.

#[cfg(any(windows, target_os = "macos"))]
mod background;
#[cfg(desktop)]
mod call_window;
#[cfg(any(windows, test))]
mod swap;
#[cfg(any(windows, target_os = "macos"))]
mod update;

use std::sync::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

use tauri::{
    AppHandle, Manager, Url, WebviewUrl, WebviewWindowBuilder,
    webview::{NewWindowResponse, PageLoadEvent, PermissionKind, PermissionResponse},
};
use tauri_plugin_deep_link::DeepLinkExt;
use tauri_plugin_opener::OpenerExt;

/// The only site this window shows. Every other link opens in the browser.
const SITE: &str = "https://themidnightsaloon.com"; // brand: site
#[cfg(desktop)]
const NAME: &str = "Midnight Saloon"; // brand: name
/// Shown until a window's page is there.
#[cfg(desktop)]
const BACKGROUND: tauri::window::Color = tauri::window::Color(20, 11, 11, 255);

/// Links that open this app from anywhere on a computer: `games.grim.saloon://open/join/670214`.
const SCHEME: &str = "games.grim.saloon";

/// What the site may ask `../native` for here, so a site newer than the app knows what it can use.
const CAN: &[&str] = if cfg!(target_os = "android") {
    &["call", "save", "share", "push"]
} else if cfg!(any(windows, target_os = "macos")) {
    &["carry", "push"]
} else {
    // Linux has no calls in its web engine, so it carries only a browser's (call_window.rs).
    &["push"]
};

/// What runs in the page before its own code: it says which system this is, and tells `../native`
/// when a call starts and stops.
const BRIDGE: &str = include_str!("bridge.js");

/// Whether the window itself goes to `url`.
fn stays(url: &Url) -> bool {
    let start_page = url.scheme() == "tauri" || url.host_str() == Some("tauri.localhost");
    let in_page = matches!(url.scheme(), "about" | "blob" | "data");
    start_page || in_page || on_site(url)
}

fn on_site(url: &Url) -> bool {
    url.origin() == Url::parse(SITE).unwrap().origin()
}

/// The page of our site a link or a notification opened in this app asks for, and for whom.
#[derive(serde::Serialize, Debug, PartialEq)]
struct Page {
    url: Url,
    account: Option<String>,
}

/// `open` in our own links stands for whoever is signed in; a notification names its account.
fn page_of(link: &Url) -> Option<Page> {
    if link.scheme() != SCHEME {
        return on_site(link).then(|| Page {
            url: link.clone(),
            account: None,
        });
    }
    let mut url = Url::parse(SITE).unwrap();
    url.set_path(link.path());
    url.set_query(link.query());
    url.set_fragment(link.fragment());
    let account = link
        .host_str()
        .filter(|host| *host != "open")
        .map(String::from);
    Some(Page { url, account })
}

/// A link that opened the app, until the site is there to follow it.
#[derive(Default)]
struct Wanted(Mutex<Option<Page>>);

/// Whether the window has our site open. Kept from what the engine says as pages load: Android says
/// it on the thread that would have to answer `window.url()`, so asking there stops the app for ten
/// seconds and then breaks it.
#[derive(Default)]
struct SiteOpen(AtomicBool);

/// Goes to the page the last link asked for. The site follows it itself, so a game can ask before
/// it's left and a call goes on; a site that doesn't answer is sent there.
fn follow(app: &AppHandle) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    if !app.state::<SiteOpen>().0.load(Ordering::SeqCst) {
        return;
    }
    let Some(page) = app.state::<Wanted>().0.lock().unwrap().take() else {
        return;
    };
    let link = serde_json::json!(page);
    let _ = window.eval(format!(
        "{{ const link = {link}; if (dispatchEvent(new CustomEvent('saloon-open', {{ detail: link, cancelable: true }}))) location.href = link.url; }}"
    ));
}

/// Whether the window should show: a call for a game in a browser has a small one of its own.
fn open_links(app: &AppHandle, links: &[Url]) -> bool {
    #[cfg(desktop)]
    if call_window::follow(app, links) {
        return false;
    }
    if let Some(page) = links.iter().find_map(page_of) {
        *app.state::<Wanted>().0.lock().unwrap() = Some(page);
        follow(app);
    }
    true
}

/// Follows one of our own links, pressed in a notification.
fn open_link(app: &AppHandle, link: &str) {
    if let Ok(link) = link.parse()
        && open_links(app, &[link])
    {
        #[cfg(desktop)]
        show(app);
    }
}

/// Brings the window to the front, or opens it again.
#[cfg(desktop)]
fn show(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.set_focus();
        return;
    }
    // Windows can't open one on the thread that all of these are called on.
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(e) = open_window(&app) {
            eprintln!("the window didn't open: {e}");
        }
    });
}

/// What the site may use without the web engine asking in its own words first. The system still asks.
fn allowed(kind: &PermissionKind) -> PermissionResponse {
    match kind {
        PermissionKind::Microphone | PermissionKind::Camera => PermissionResponse::Allow,
        _ => PermissionResponse::Default,
    }
}

/// The folder of a copy that was unzipped, not installed. It keeps its data there, so it leaves
/// nothing on the computer, and updates itself there (swap.rs). The workflow puts `portable.txt`
/// in the zip.
#[cfg(windows)]
fn portable() -> Option<std::path::PathBuf> {
    let program = std::env::current_exe().ok()?;
    let folder = program.parent()?;
    folder
        .join("portable.txt")
        .exists()
        .then(|| folder.to_owned())
}

/// Where this app keeps its data, when that isn't where the system wants it.
fn data_folder() -> Option<std::path::PathBuf> {
    #[cfg(windows)]
    return portable().map(|folder| folder.join("data"));
    #[cfg(not(windows))]
    None
}

fn bridge(version: &str) -> String {
    let system = serde_json::json!({
        "system": std::env::consts::OS,
        "version": version,
        "site": SITE,
        "can": CAN,
    });
    let bridge = BRIDGE.replace("__SYSTEM__", &system.to_string());
    if cfg!(feature = "probe") {
        bridge
            + &include_str!("probe.js")
                .replace("__PUSH_KEY__", option_env!("PROBE_PUSH_KEY").unwrap_or(""))
    } else {
        bridge
    }
}

/// Where the news comes from: our site, or what the workflow stands in its place (news-probe.ts).
fn news_site() -> &'static str {
    match std::env::var("PROBE_NEWS") {
        Ok(site) if cfg!(feature = "probe") => site.leak(),
        _ => SITE,
    }
}

/// What `probe.js` found, for the workflow to read.
fn is_probe(url: &Url) -> bool {
    let probe = cfg!(feature = "probe") && url.scheme() == "saloon-probe";
    if probe {
        println!("PROBE {}", url.path());
        // An iPhone app's output goes to the system's log instead.
        if cfg!(target_os = "ios") {
            let file = std::env::temp_dir().join("probe.txt");
            std::fs::write(file, format!("PROBE {}\n", url.path())).unwrap();
        }
    }
    probe
}

fn open_window(app: &AppHandle) -> tauri::Result<()> {
    if app.get_webview_window("main").is_some() {
        return Ok(());
    }
    let outside = {
        let app = app.clone();
        move |url: &Url| {
            if matches!(url.scheme(), "https" | "http" | "mailto")
                && let Err(e) = app.opener().open_url(url.as_str(), None::<&str>)
            {
                eprintln!("the link didn't open: {e}");
            }
        }
    };
    let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .initialization_script(bridge(&app.package_info().version.to_string()))
        .on_permission_request(|_, kind| allowed(&kind))
        .on_page_load(|window, load| {
            let app = window.app_handle();
            let open = load.event() == PageLoadEvent::Finished && on_site(load.url());
            app.state::<SiteOpen>().0.store(open, Ordering::SeqCst);
            if open {
                follow(app);
            }
        })
        .on_navigation({
            let outside = outside.clone();
            move |url| {
                let stay = stays(url);
                if !stay && !is_probe(url) {
                    outside(url);
                }
                stay
            }
        })
        .on_new_window(move |url, _| {
            outside(&url);
            NewWindowResponse::Deny
        });
    #[cfg(desktop)]
    let window = window
        .title(NAME)
        .inner_size(1280.0, 832.0)
        .min_inner_size(380.0, 560.0)
        .background_color(BACKGROUND)
        // Into the Downloads folder, under the name the site gives.
        .on_download(|_, _| true)
        // The site has its own places to drop a file on.
        .disable_drag_drop_handler();
    #[cfg(windows)]
    let window = match data_folder() {
        Some(folder) => window.data_directory(folder),
        None => window,
    };
    // Apple's engine sleeps in a hidden window, and a call would sleep with it.
    #[cfg(any(target_os = "macos", target_os = "ios"))]
    let window =
        window.background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled);
    // iPhones keep the site for when there's no internet only for the app's own sites
    // (Info.ios.plist lists them).
    #[cfg(target_os = "ios")]
    let window = window.limit_navigations_to_app_bound_domains(true);
    window.build()?;
    #[cfg(any(windows, target_os = "macos"))]
    background::over(app);
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, args, _| {
        // A link is followed as one, below.
        if !args.iter().any(|arg| arg.starts_with(SCHEME)) {
            show(app);
        }
    }));
    // Starts the call engine; the page itself may not use it.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_shell::init());
    #[cfg(any(windows, target_os = "macos"))]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(update::Waiting::default());
    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_saloon::init(
            SITE,
            news_site(),
            data_folder(),
            open_link,
        ))
        .plugin(tauri_plugin_deep_link::init())
        .manage(Wanted::default())
        .manage(SiteOpen::default())
        .setup(|app| {
            app.deep_link().on_open_url({
                let app = app.handle().clone();
                move |event| {
                    if open_links(&app, &event.urls()) {
                        #[cfg(desktop)]
                        show(&app);
                    }
                }
            });
            let links = app.deep_link().get_current().ok().flatten();
            if open_links(app.handle(), &links.unwrap_or_default()) {
                open_window(app.handle())?;
            }
            #[cfg(any(windows, target_os = "macos"))]
            update::fetch(app.handle());
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("the window didn't open")
        .run(|_app, _event| {
            #[cfg(any(windows, target_os = "macos"))]
            {
                update::on_event(_app, &_event);
                background::on_event(_app, &_event);
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn shown_here(url: &str) -> bool {
        stays(&Url::parse(url).unwrap())
    }

    #[test]
    fn shows_our_own_site_and_the_start_page() {
        assert!(shown_here(&format!("{SITE}/join#670214")));
        assert!(shown_here("tauri://localhost"));
        assert!(shown_here("http://tauri.localhost/"));
        assert!(shown_here("about:srcdoc"));
    }

    #[test]
    fn sends_every_other_site_to_the_browser() {
        assert!(!shown_here("https://github.com/"));
        assert!(!shown_here(&format!("{SITE}.example.com/")));
        assert!(!shown_here(&SITE.replace("https", "http")));
        assert!(!shown_here("mailto:someone@example.com"));
    }

    #[test]
    fn follows_links_to_our_own_site_only() {
        let page = |link: &str| {
            page_of(&Url::parse(link).unwrap()).map(|page| (String::from(page.url), page.account))
        };
        let room = format!("{SITE}/join/670214?as=player#k=1");
        let to_room = |host: &str| page(&format!("{SCHEME}://{host}/join/670214?as=player#k=1"));
        assert_eq!(page(&room), Some((room.clone(), None)));
        assert_eq!(to_room("open"), Some((room.clone(), None)));
        assert_eq!(to_room("aB3-x"), Some((room, Some("aB3-x".into()))));
        assert_eq!(
            page(&format!("{SCHEME}://open//example.com/")),
            Some((format!("{SITE}//example.com/"), None))
        );
        assert_eq!(page("https://example.com/join/670214"), None);
        assert_eq!(page("javascript:alert(1)"), None);
    }

    #[test]
    fn tells_the_page_which_system_it_is_on() {
        assert!(!bridge("1.0.7").contains("__SYSTEM__"));
        assert!(bridge("1.0.7").contains(std::env::consts::OS));
        assert!(bridge("1.0.7").contains(r#""version":"1.0.7""#));
    }
}
