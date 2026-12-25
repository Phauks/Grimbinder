# The call host program

A program for Windows, Mac and Linux that carries a room's voices and pictures on the
Storyteller's own computer, in place of our call service (plan M197). The room, the game, chat and
votes stay on our server. Players install nothing.

- `engine/` (Go, on [Pion](https://github.com/pion/webrtc)): connects out to the room, answers what
  the room would ask Cloudflare's Realtime SFU, and passes the call on. `src/lib/core/sync/call-host.ts`
  says what the two say to each other; `worker/call-host.ts` is the room's side.
- `window/` (Svelte, from the app's own components): the page in its window.
- `app/` (Rust, on [Tauri](https://v2.tauri.app)): the window itself. It opens from the link
  `grim-games-host://call/<room code>#<key>`, only for our own site, and runs the engine.

What it passes on is locked by each device with keys the room gives out and the program never sees
(`src/lib/core/sync/call-locks.ts`). When it stops, falls silent for 6 seconds or loses its
connection, the room moves the call to our servers.

## Running it

```sh
npm run host:window          # the page, into window/dist
programs/call-host/engine.sh # the engine, into app/binaries
cd programs/call-host/app
cargo run -- 'grim-games-host://call/<room code>?site=http://localhost:8787#<key>'
```

A developer's build takes `site`; a released one only knows ours. An admin gets a key with
`POST /api/room/<code>/call-host`. The tests are `go test ./...` in `engine/`, `cargo test` in
`app/`, and `host-state.test.ts` for the page. The Call host program workflow builds unsigned
installers for all three systems.
