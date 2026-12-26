# The call host program

A program for Windows, Mac and Linux that carries a room's voices and pictures on the
Storyteller's own computer, in place of our call service (plan M197). The room, the game, chat and
votes stay on our server. Players install nothing.

- `engine/` (Go, on [Pion](https://github.com/pion/webrtc)): connects out to the room, answers what
  the room would ask Cloudflare's Realtime SFU, and passes the call on. `src/lib/core/sync/call-host.ts`
  says what the two say to each other; `worker/call-host.ts` is the room's side.
- `window/` (Svelte, from the app's own components): the page in its window.
- `app/` (Rust, on [Tauri](https://v2.tauri.app)): the window itself. It opens from the link
  `grim-games-host://call/<room code>#<key>`, only for our own site.
- `carrier/` (Rust): starts the engine and starts it again if it stops, for this program and for our
  own app (`programs/app`), which hosts on Windows and Mac without this one.

What it passes on is locked by each device with keys the room gives out and the program never sees
(`src/lib/core/sync/call-locks.ts`). When it stops, falls silent for 6 seconds or loses its
connection, the room moves the call to our servers.

## How a call gets there

1. In Change call the Storyteller chooses Your computer (`src/lib/features/voice/HostHere.svelte`),
   on a computer. Download gives them the installer from
   `/api/call-host/program/{windows,mac,linux}`, which reads `call-host/{exe,dmg,deb}` in the
   `BUILD_FILES` bucket.
2. Open it makes a key and follows the link above. The program connects and tests its upload. The
   call hasn't moved yet. `grim-games-host://show` brings an open window to the front.
3. Save sends the room `voice-program`, and the call moves. Each player is asked first whether the
   computer may see their internet address (`CallOnHost.svelte`); hiding it goes through our relay,
   whose data counts in the monthly limit.

## Running it

```sh
npm run host:window          # the page, into window/dist
programs/call-host/engine.sh # the engine, into app/binaries
cd programs/call-host/app
cargo run -- 'grim-games-host://call/<room code>?site=http://localhost:8787#<key>'
```

A developer's build takes `site`; a released one only knows ours. Open it gets the key with
`POST /api/room/<code>/call-host`. The tests are `go test ./...` in `engine/`, `cargo test` and
`cargo test -p call-carrier` in `app/`, and `host-state.test.ts` for the page.

## The installers

The Call host program workflow (`.github/workflows/call-host.yml`) builds unsigned installers for all
three systems. Those of `main` go to the site by themselves (`scripts/put-call-host.ts`): GitHub
vouches for the run, and the site takes them from nothing else (`worker/github-proof.ts`).

The Mac program is signed without a name (`signingIdentity: "-"`), because a Mac with an Apple chip
won't open a downloaded program that has no signature. Its owner still has to allow it once in
[Privacy & Security](https://v2.tauri.app/distribute/sign/macos/).
