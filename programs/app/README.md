# The app

Our site in a window of its own, for Android, iPhone, Windows, Mac and Linux (plan M205; Trevor, 2026-12-26: "Let's stick with Tauri"). [Tauri](https://v2.tauri.app) shows it in each system's own web engine, so there is one set of screens, and a change to the site reaches every app at once.

- `src/lib.rs`: the window. It shows only our site; every other link opens in the browser.
- `src/bridge.js`: runs in the page before its own code. It sets `window.saloonApp` (the system and the app's version), which is how the site knows it is in the app.
- `www/`: the first page. It goes on to the site, or says so when there's no internet.
- `native/`: what a web page can't do by itself, as a Tauri plugin. On Android it keeps a call going behind other apps.
- `capabilities/site.json`: what the site may ask of the app. Keep it narrow: the site is a web page, so a fault in it reaches everything listed there.

`gen/` (the Android and Xcode projects) and `icons/` are made by the commands below and never edited or committed. What they need to say goes in `tauri.conf.json`, `Info*.plist`, `icons.json` or `native/`.

## Running it

```sh
cd programs/app
npm ci
npm run icons                 # from static/icons
npx tauri dev                 # on this computer
npx tauri android init && npm run icons && npx tauri android build --apk
npx tauri ios init && npm run icons && npx tauri ios build   # on a Mac
```

`cargo test` tests which links stay in the window. The App workflow (`.github/workflows/app.yml`) builds all five, opens each one with `open.sh`, and keeps a picture of it and what its web engine can do for a call.

## What each web engine can't do

| System  | Engine    | Missing                                                                                                                                                                           |
| ------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android | WebView   | Web Push; sharing its screen in a call                                                                                                                                            |
| iPhone  | WKWebView | Web Push; sharing its screen in a call. The microphone may go quiet behind other apps ([WebKit bug 233419](https://bugs.webkit.org/show_bug.cgi?id=233419)): not tried on one yet |
| Mac     | WKWebView | Web Push; keeping the site for when there's no internet                                                                                                                           |
| Windows | WebView2  | Web Push                                                                                                                                                                          |
| Linux   | WebKitGTK | Web Push; calls (it has no `RTCPeerConnection`, seen in 2.52)                                                                                                                     |

## Before a store takes it

`identifier` in `tauri.conf.json` can't change once a store has the app. The workflow signs nothing: Google Play, the App Store and Microsoft's store each need an account of ours and its keys.
