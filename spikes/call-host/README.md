# Trial: a program on the host's computer carries the call

Not for `main`. It answers one question: can a downloaded program carry a room's voices and pictures in place of Cloudflare's Realtime SFU, while the room, the game, chat and votes stay on Cloudflare?

- `main.go`, `sfu.go`: the program, on [Pion](https://github.com/pion/webrtc). It dials out to `/api/room/<code>/call-host` with a key the room made, and answers the same requests as Cloudflare's SFU. `-check` only reports on this computer's connection.
- `router.go`: asks the home router to open a port (NAT-PMP, then UPnP). `awake_*.go`: stops the computer going to sleep by itself.
- `../../worker/call-host.ts`: the room's side. When the program goes quiet, the call moves to Cloudflare and everyone joins again.
- `real-app.spike.ts`: the real app in real Chromium. `load/`: a 13-person call. `nat/`: home routers of each common kind, in Linux network namespaces. `outside/`: the outside world for those.

## Run it

```bash
go build -o /tmp/ch/callhost . && go build -o /tmp/ch/load ./load && go build -o /tmp/ch/outside ./outside
/tmp/ch/callhost -listen 127.0.0.1:9801 -loopback -stun "" -upnp=false &   # stands in for Cloudflare
printf 'REALTIME_APP_ID=cloud\nREALTIME_APP_SECRET=x\nREALTIME_BASE=http://127.0.0.1:9801\n' > ../../.dev.vars
npm run preview                                                             # from the repo root
npx playwright test -c spikes/call-host/playwright.config.ts
nat/net.sh up && nat/run.sh && nat/upload.sh 12 -people 13 -hd && nat/net.sh down   # needs root
```

## Not built

- Recording a game and its transcript read the call through Cloudflare's WebSocket adapters, which the program doesn't have. Live captions are written on each reader's own device and work (`captions.spike.ts`).
- The program gives voices no priority over pictures when the host's upload is full.
- Voices and pictures are readable inside the program: nothing encrypts them from the host.
- There is no button in the app: the test asks the room for the key itself.
