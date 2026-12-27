//! One notification, in the system's own way.

use tauri::{AppHandle, Runtime};

pub struct Toast {
    pub title: String,
    pub body: String,
    /// One with the same tag takes the place of the last, where the system can.
    #[cfg_attr(not(windows), allow(dead_code))]
    pub tag: String,
    /// What a press on it opens: a link of the app's own.
    pub link: String,
}

pub fn show<R: Runtime>(app: &AppHandle<R>, toast: Toast) {
    #[cfg(windows)]
    if let Err(e) = windows_toast::show(&app.config().identifier, &toast) {
        eprintln!("the notification didn't show: {e}");
    }
    #[cfg(not(windows))]
    {
        let app = app.clone();
        // It waits there until the notification is pressed or gone.
        std::thread::spawn(move || {
            if let Err(e) = press(&app, &toast) {
                eprintln!("the notification didn't show: {e}");
            }
        });
    }
}

/// Before the first one: Windows shows none for a program it doesn't know by name.
pub fn ready<R: Runtime>(_app: &AppHandle<R>) {
    #[cfg(windows)]
    if let Err(e) = windows_toast::ready(_app) {
        eprintln!("Windows doesn't know the app: {e}");
    }
}

#[cfg(not(windows))]
fn press<R: Runtime>(app: &AppHandle<R>, toast: &Toast) -> notify_rust::error::Result<()> {
    use notify_rust::{Notification, NotificationResponse};
    use tauri::Manager;

    #[cfg(target_os = "macos")]
    let _ = notify_rust::set_application(&app.config().identifier);
    let mut note = Notification::new();
    note.summary(&toast.title).body(&toast.body).auto_icon();
    #[cfg(target_os = "linux")]
    note.action("default", "");
    let link = toast.link.clone();
    note.show()?
        .wait_for_response(|said: &NotificationResponse| {
            if matches!(said, NotificationResponse::Default) {
                (app.state::<crate::Open<R>>().0)(app, &link);
            }
        })
}

/// Pressing one opens its link, which Windows does itself: later, from the Action Center, too.
#[cfg(windows)]
mod windows_toast {
    use tauri::{AppHandle, Runtime};
    use tauri_plugin_deep_link::DeepLinkExt;
    use windows::{
        Data::Xml::Dom::XmlDocument,
        UI::Notifications::{ToastNotification, ToastNotificationManager},
        core::HSTRING,
    };

    use super::Toast;

    fn escaped(text: &str) -> String {
        text.chars()
            .map(|c| match c {
                '&' => "&amp;".into(),
                '<' => "&lt;".into(),
                '>' => "&gt;".into(),
                '"' => "&quot;".into(),
                c if c.is_control() => " ".into(),
                c => c.to_string(),
            })
            .collect()
    }

    pub fn show(id: &str, toast: &Toast) -> windows::core::Result<()> {
        let xml = XmlDocument::new()?;
        xml.LoadXml(&HSTRING::from(format!(
            r#"<toast activationType="protocol" launch="{}"><visual><binding template="ToastGeneric"><text>{}</text><text>{}</text></binding></visual></toast>"#,
            escaped(&toast.link),
            escaped(&toast.title),
            escaped(&toast.body)
        )))?;
        let note = ToastNotification::CreateToastNotification(&xml)?;
        // Windows takes 64 characters.
        let tag: String = toast.tag.chars().rev().take(64).collect();
        note.SetTag(&HSTRING::from(tag))?;
        note.SetGroup(&HSTRING::from("news"))?;
        ToastNotificationManager::CreateToastNotifierWithId(&HSTRING::from(id))?.Show(&note)
    }

    /// The installer does both of these. A copy that was unzipped has to itself.
    pub fn ready<R: Runtime>(app: &AppHandle<R>) -> Result<(), Box<dyn std::error::Error>> {
        let config = app.config();
        let name = config.product_name.as_deref().unwrap_or_default();
        windows_registry::CURRENT_USER
            .create(format!(
                r"Software\Classes\AppUserModelId\{}",
                config.identifier
            ))?
            .set_string("DisplayName", name)?;
        Ok(app.deep_link().register(&config.identifier)?)
    }
}
