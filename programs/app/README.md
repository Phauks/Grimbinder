# The app

Our site in a window of its own, for Android, iPhone, Windows, Mac and Linux (plan M205; Trevor, 2026-12-26: "Let's stick with Tauri"). [Tauri](https://v2.tauri.app) shows it in each system's own web engine, so there is one set of screens, and a change to the site reaches every app at once.

- `src/lib.rs`: the window. It shows only our site; every other link opens in the browser.
- `src/bridge.js`: runs in the page before its own code. It sets `window.saloonApp` (the system and the app's version), which is how the site knows it is in the app.
- `www/`: the first page. It goes on to the site, or says so when there's no internet.
- `native/`: what a web page can't do by itself, as a Tauri plugin. On Android it keeps a call going behind other apps, saves files, opens Android's Share and shows notifications; on computers it carries a room's call (below) and shows notifications. `CAN` in `src/lib.rs` lists what each system has, and the site asks `appCan` (`src/lib/ui/own-app.ts`) before using any of it: a store's copy of the app can be older than the site.
- `capabilities/site.json` and `site-computer.json`: what the site may ask of the app, on phones and on computers. Keep it narrow: the site is a web page, so a fault in it reaches everything listed there.

`gen/` (the Android and Xcode projects) and `icons/` are made by the commands below and never edited or committed. What they need to say goes in `tauri.conf.json`, `Info*.plist`, `icons.json` or `native/`.

## Running it

```sh
cd programs/app
npm ci
npm run icons                 # from static/icons
../call-host/engine.sh        # computers only: the call engine, which needs Go
(cd ../.. && npm ci && npm run call:window) # and the window for a call it carries
npx tauri dev                 # on this computer
npx tauri android init && npm run icons && npx tauri android build --apk
npx tauri ios init && npm run icons && npx tauri ios build   # on a Mac
```

`cargo test` tests which links stay in the window. The App workflow (`.github/workflows/app.yml`) builds all five, opens each one with `open.sh`, and keeps a picture of it and what its web engine can do for a call.

## Links and notifications

A link to our site opens in the app: on phones through the system's own check that the app and the site belong together (`static/.well-known/`, which needs the stores' keys), and anywhere as `games.grim.saloon://open/<page>`. `src/lib.rs` hands the page to the site, which goes there itself (`followAppLinks`), so a game can still ask before it's left.

No web engine an app can use has Web Push. On Android the app gets a Web Push address from Google's services with the site's own key, through [UnifiedPush's libraries](https://unifiedpush.org/developers/embedded_fcm/) (Apache 2.0), so there is no Firebase project and the Worker pushes as it does to a browser. The address ends in `#app`, and the Worker then sends what to show (`appPush` in `src/lib/core/protocol/push/shown.ts`). `push-probe.ts` sends one to GitHub's emulator.

On a computer there is no such service to use, so the app holds a line of its own open to our Worker (`native/src/news.rs`, `worker/app-line.ts`), and the Worker sends to that line instead. The line's address is the SHA-256 of a secret only that copy of the app has. News waits there for an app that isn't running, as long as a push service would hold it. With notifications on, closing the window leaves the app running: in the Dock on a Mac, and as an icon by the clock on Windows (`src/background.rs`). Linux ends with its window. `news-probe.ts` stands in for the Worker in the workflow. An app that has been quit shows nothing until it's opened: that needs Apple's push service on a Mac, for paid members, and Microsoft's on Windows.

## Carrying a room's call

On computers the app holds the engine that carries a call (`programs/call-host`), which runs only while a room uses it. Offering this computer in Servers asks for it:

- **In the app**, the page asks (`carry_start`, `native/src/carry.rs`). Closing the window while the call runs here asks first (`saloon-close`, `ClosingDialog.svelte`).
- **In a browser**, the page opens `games.grim.saloon://call/<room code>#<key>`, and the app shows a small window (`src/call_window.rs`, `programs/call-host/window`). It asks before a call runs here, once for each link, and nothing connects before a yes (`native/src/links.rs`). Then it shows what runs here. Closing it moves the call to our servers. This is how people host on Linux, whose web engine has no calls.

The engine only ever connects to our own site. There used to be a program of its own for this, Midnight Saloon Host 0.1.0 (Trevor, 2026-12-27: "I only want one download"). It isn't built or offered any more, but copies people have still work: their browser opens `grim-games-host://`, and the room speaks the same format. The .deb `replaces` its package, because both hold a `/usr/bin/call-engine`.

Windows and Mac update themselves (`src/update.rs`). On Linux that would ask for a password, so people download a new one; the site inside is always the newest.

## What each web engine can't do

| System  | Engine    | Missing                                                                                                                                                                           |
| ------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Android | WebView   | Sharing its screen in a call                                                                                                                                                      |
| iPhone  | WKWebView | Web Push; sharing its screen in a call. The microphone may go quiet behind other apps ([WebKit bug 233419](https://bugs.webkit.org/show_bug.cgi?id=233419)): not tried on one yet |
| Mac     | WKWebView | Web Push (the app's own line stands in); keeping the site for when there's no internet                                                                                            |
| Windows | WebView2  | Web Push: it says it has it, and nothing arrives (the app's own line stands in)                                                                                                   |
| Linux   | WebKitGTK | Web Push (the app's own line stands in); calls (it has no `RTCPeerConnection`, seen in 2.52)                                                                                      |

## Before a store takes it

`identifier` in `tauri.conf.json` can't change once a store has the app. The workflow signs nothing: Google Play, the App Store and Microsoft's store each need an account of ours and its keys.
