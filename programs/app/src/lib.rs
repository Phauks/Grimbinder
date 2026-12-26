//! The app for Android, iPhone, Windows, Mac and Linux: our site in a window of its own, in each
//! system's own web engine, with what a web page can't do by itself in `../native`.

use tauri::{
    Url, WebviewUrl, WebviewWindowBuilder,
    webview::{NewWindowResponse, PermissionKind, PermissionResponse},
};
use tauri_plugin_opener::OpenerExt;

/// The only site this window shows. Every other link opens in the browser.
const SITE: &str = "https://themidnightsaloon.com"; // brand: site
const NAME: &str = "Midnight Saloon"; // brand: name

/// What the site may ask `../native` for here, so a site newer than the app knows what it can use.
const CAN: &[&str] = if cfg!(target_os = "android") {
    &["call", "save", "share"]
} else {
    &[]
};

/// What runs in the page before its own code: it says which system this is, and tells `../native`
/// when a call starts and stops.
const BRIDGE: &str = include_str!("bridge.js");

/// Whether the window itself goes to `url`.
fn stays(url: &Url) -> bool {
    let start_page = url.scheme() == "tauri" || url.host_str() == Some("tauri.localhost");
    let in_page = matches!(url.scheme(), "about" | "blob" | "data");
    start_page || in_page || url.origin() == Url::parse(SITE).unwrap().origin()
}

/// What the site may use without the web engine asking in its own words first. The system still asks.
fn allowed(kind: &PermissionKind) -> PermissionResponse {
    match kind {
        PermissionKind::Microphone | PermissionKind::Camera => PermissionResponse::Allow,
        _ => PermissionResponse::Default,
    }
}

fn bridge() -> String {
    let system = serde_json::json!({
        "system": std::env::consts::OS,
        "version": env!("CARGO_PKG_VERSION"),
        "site": SITE,
        "can": CAN,
    });
    let bridge = BRIDGE.replace("__SYSTEM__", &system.to_string());
    if cfg!(feature = "probe") {
        bridge + include_str!("probe.js")
    } else {
        bridge
    }
}

/// What `probe.js` found, for the workflow to read.
fn is_probe(url: &Url) -> bool {
    let probe = cfg!(feature = "probe") && url.scheme() == "saloon-probe";
    if probe {
        println!("PROBE {}", url.path());
    }
    probe
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _, _| {
        use tauri::Manager;
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }));
    builder
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_saloon::init())
        .setup(|app| {
            let outside = {
                let app = app.handle().clone();
                move |url: &Url| {
                    if matches!(url.scheme(), "https" | "http" | "mailto")
                        && let Err(e) = app.opener().open_url(url.as_str(), None::<&str>)
                    {
                        eprintln!("the link didn't open: {e}");
                    }
                }
            };
            let window =
                WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                    .initialization_script(bridge())
                    .on_permission_request(|_, kind| allowed(&kind))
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
                .background_color(tauri::window::Color(20, 11, 11, 255))
                // Into the Downloads folder, under the name the site gives.
                .on_download(|_, _| true)
                // The site has its own places to drop a file on.
                .disable_drag_drop_handler();
            // iPhones keep the site for when there's no internet only for the app's own sites
            // (Info.ios.plist lists them).
            #[cfg(target_os = "ios")]
            let window = window.limit_navigations_to_app_bound_domains(true);
            window.build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("the window didn't open");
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
    fn tells_the_page_which_system_it_is_on() {
        assert!(!bridge().contains("__SYSTEM__"));
        assert!(bridge().contains(std::env::consts::OS));
    }
}
