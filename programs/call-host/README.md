# Calls on people's own computers

The part of our own app (`programs/app`) that carries a room's voices and pictures on someone's
own computer, in place of our call service (plan M197). Anyone in the room can offer theirs. The room, the game, chat and
votes stay on our server. Players install nothing.

- `engine/` (Go, on [Pion](https://github.com/pion/webrtc)): connects out to the room, answers what
  the room would ask Cloudflare's Realtime SFU, and passes the call on. `src/lib/core/sync/call-host.ts`
  says what the two say to each other; `worker/call-host.ts` is the room's side.
- `carrier/` (Rust): starts the engine and starts it again if it stops, for `programs/app`.
- `window/` (Svelte, from the site's own components): the app's small window while it carries a call
  for a game in a browser.

What it passes on is locked by each device with keys the room gives out and the program never sees
(`src/lib/core/sync/call-locks.ts`). When it stops, falls silent for 6 seconds or loses its
connection, the room moves the call to our servers.

It sees which connection gets whose voice, so its owner could work out who talks in private. The
room gives names by connection only to the Storyteller's own computer, and people are told.

## How a call gets there

1. Servers in the Call view (`src/lib/features/voice/Servers.svelte`) sends people to the Downloads
   page for our own app.
2. Offer my computer makes a key and asks the app, through its page or with a link from a browser
   (`src/lib/features/call-host/program-here.svelte.ts`). The engine connects and tests its
   upload, and the computer is on everyone's list (`worker/call-computers.ts`). The call hasn't
   moved yet.
3. The Storyteller picks a computer (`voice-server`). Its owner is asked each time
   (`RunHere.svelte`), and the call moves once they agree. The others are asked before their device
   connects to that person's computer (`CallOnHost.svelte`), as it sees their address. A
   stream's page goes through our relay instead, whose data counts in the monthly limit.
4. A computer that carried a call and doesn't any more hears `idle`, and stays on the list.

## Running it

```sh
npm run call:window          # the page, into programs/app/www/call
programs/call-host/engine.sh # the engine, into programs/app/binaries
```

Then run the app (`programs/app/README.md`) with `games.grim.saloon://call/<room code>#<key>`. Offer my
computer gets the key with `POST /api/room/<code>/call-host`. The tests are `go test ./...` in
`engine/`, `cargo test -p call-carrier` in `programs/app`, and `host-state.test.ts` for the page. The
App workflow (`.github/workflows/app.yml`) runs them and builds the installers.
