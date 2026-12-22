# Voice codec negotiation and performance test plan

## Scope

The implementation negotiates one video codec per voice room. It does not publish multiple
codec families, transcode media, or change the default production preference. Opus audio remains
unchanged.

The current flow is:

1. Each voice socket advertises separate sender and receiver codec capabilities in `voice-ready`.
2. The room intersects capabilities across its connected voice participants, including listen-only
   participants that still need to decode incoming video.
3. The room selects VP9 first, AV1 second, and VP8 as the compatibility fallback.
4. The server sends `voice-codec` when the room selection changes.
5. A connected client restarts its SFU PeerConnection so its next offer/answer uses the room codec.
6. Publisher transceivers apply codec preferences before creating an offer. Subscriber transceivers
   apply preferences after the SFU offer is installed and before creating the answer.

The pure capability and selection primitives are in `room-voice-codecs.ts`; tests are in
`room-voice-codecs.test.ts`. `room-voice-codec-metrics.ts` summarizes negotiated codec counters
from WebRTC stats snapshots. It does not itself schedule sampling or upload telemetry.

## Selection rules

- Every participant publishing video must support the selected encoder.
- Every participant receiving video, including listen-only participants, must support the decoder.
- A participant with no video sender still constrains decoding if they receive other people's video.
- VP8 is selected only when every active video sender and receiver supports it. VP9-before-AV1
  is an experiment order, not a claim that VP9 is always faster or more efficient.
- If no codec is common, the room disables video subscriptions and clients omit their video
  transceiver. Audio continues on Opus. Clients also release local camera capture while no shared
  video codec exists; when membership or capabilities restore a codec, renegotiation reacquires
  the camera without reopening an already-live microphone.
- If capability APIs are missing, the client advertises VP8 as its conservative baseline.
- A no-common-codec state is represented explicitly; it must never be coerced to VP8.

## Selecting media inputs and future video sources

The in-call device controls already expose independent microphone and camera selectors. The
selected device IDs are stored locally in the browser, device lists are refreshed on
`devicechange`, and a live selection is applied by opening a replacement track and using
`RTCRtpSender.replaceTrack()`. The selector's Default option follows the browser/OS default;
explicit selections remain pinned while that device is available.

A deliberate input change must not silently select a different device. In particular, a failed
camera switch must not reset a separately selected microphone. `openTrack()` therefore opens
only the requested media kind and uses the selected device ID as an exact constraint. If that
device disappears during the operation, the switch reports the error and leaves the current
sender untouched; normal device-removal recovery can then fall back to Default when the selected
device is no longer listed. A browser test verifies the exact camera constraint and that a
missing selected camera does not cause a retry against the default input.

Screen sharing is not implemented yet. Keep it as a future video-source mode, not as another
camera device ID:

- Preserve the user's selected camera independently from the currently active video source.
- Model the active source explicitly (camera or screen/window/tab) while keeping one outgoing
  video sender per participant in the initial design.
- Start screen capture only from an explicit user action through `getDisplayMedia()`; browsers
  require a fresh user choice/permission and do not support silently restoring a prior display
  capture after reconnect.
- Replace the existing video sender's track when sharing starts. When the display track ends
  (including the browser's Stop sharing control), restore the previously selected camera if the
  user still wants camera video; otherwise leave video off.
- Do not persist display-surface identifiers or automatically restart screen capture after a
  room move, reconnect, or page reload.
- Treat display capture dimensions, frame rate, and content type separately from camera profiles.
  Screen content may benefit from lower frame rate and sharper text, while camera video prioritizes
  motion and natural image quality. Re-evaluate encoder limits and egress before choosing defaults.
- Keep microphone capture and Opus negotiation independent from every video-source transition.

The initial screen-share implementation should reuse the same room-wide codec policy and existing
video sender, so screen sharing does not imply multi-codec publishing or an extra SFU video track.
A later product decision can consider simultaneous camera plus screen tracks, but that requires
separate subscription, layout, bandwidth-budget, and moderation design.

## Per-device encoder suitability

Codec support is not the same as real-time encoding performance. Before a publisher advertises an
advanced codec as eligible, query `navigator.mediaCapabilities.encodingInfo()` for both simulcast publishing layers in both orientations: landscape large (640x480, 15 fps, 500 kbps),
landscape small (240x180, 12 fps, 100 kbps), portrait large (480x640, 15 fps, 500 kbps), and
portrait small (180x240, 12 fps, 100 kbps).
Record the browser's `supported`, `smooth`, and `powerEfficient` result separately from WebRTC sender
capabilities. A codec is eligible when
it is supported and smooth; `powerEfficient` is retained as an energy signal, not a hard
eligibility gate. The preflight requires all four orientation/layer profiles to be supported and smooth, but queries them
separately; it does not model the combined cost of simultaneous simulcast encoders. This deliberately
conservative gate avoids advertising an advanced codec that fails after a phone rotates. The query is advisory and can be optimistic before the
browser has runtime data.

When a camera track is replaced or reopened, the sender reads that track's actual width and
height and recalculates each simulcast layer's `scaleResolutionDownBy` using its RID and
orientation-aware target bounds. The same adjustment now runs during an active call: while the
peer connection is connected, the client polls the live camera track's `getSettings()` once per
second, waits for two consecutive readings of a changed width/height pair, then updates the
simulcast scales without renegotiating or replacing the track. The Media Capture specification
requires `getSettings()` to reflect rotated output dimensions on systems that automatically rotate
captured frames. The update preserves each layer's bitrate and frame-rate caps. If a browser
rejects the live scale update, the call remains active and a later poll retries; it does not
trigger codec fallback. Browsers that keep reporting fixed sensor dimensions despite rotating
their output still require physical-device verification.

The pure helpers `assessVideoEncoder()` and `assessLocalVideoCodecCapabilities()` implement
this query and are unit tested. The client now sends its preflight-filtered send list in
`voice-ready`: VP8 remains the compatibility baseline, while an advanced codec is advertised
for sending only when all four layer/orientation queries confirm it is supported and smooth. A missing API, rejected query,
or unknown result must not prevent joining voice; it simply does not qualify an advanced codec. Receive capability advertisement remains based on browser receiver capabilities.

### Runtime overload detection

MediaCapabilities is a preflight signal, not a benchmark. The browser/device must also be observed
during a real call using outbound-rtp stats:

- `qualityLimitationReason` and `qualityLimitationDurations`, where available.
- `framesEncoded`, `framesPerSecond`, `framesDropped`, and `totalEncodeTime`, where exposed.
- `bytesSent` and `targetBitrate` to distinguish encoder limitations from network adaptation.

Sample periodically and compare deltas, not lifetime counters. The current pure health helper
separates `qualityLimitationReason: cpu` from `bandwidth`, and its hysteresis helper requires
three consecutive CPU-limited samples before recommending a codec downgrade. Missing samples
reset the streak. The client now samples `RTCPeerConnection.getStats()` every five seconds while
connected. After three consecutive CPU-limited samples it applies a two-stage profile ladder:
first 75% of the current bitrate, at most 12 fps, and at least 1.5x downscaling; then 50% of the
reduced bitrate, at most 8 fps, and at least 2x downscaling. If overload persists after both steps
on VP9/AV1 and VP8 is available, it reports that codec as unsuitable; the room removes it from
that publisher's send list and renegotiates the next common codec. Network-limited samples do not trigger a codec downgrade. First reduce the publishing profile
(frame rate/resolution/bitrate); if overload persists, request the next codec the room can
negotiate. A publisher cannot independently change codec while the room is on a single shared
codec. Per-publisher codec choice becomes possible only with a later multi-codec publication and
SFU-routing design.

After a publisher falls back to VP8 for sustained advanced-codec CPU overload, it waits for
12 consecutive healthy five-second samples (one minute) before one recovery probe. The probe
re-runs the same profile-specific MediaCapabilities preflight and only re-advertises a previously
rejected codec if it is still reported supported and smooth. The room then re-evaluates its shared
codec and renegotiates if appropriate. Each VoiceCall instance makes at most one recovery probe,
so an unstable device cannot repeatedly oscillate between VP8 and an advanced codec. A failed or
inconclusive probe leaves the working VP8 call untouched.

Do not collect or persist device model identifiers for this decision. Send only the minimal
codec/profile suitability and runtime health signals needed by the room.

## Automated coverage

### Capability and policy unit tests

- MIME type normalization and unsupported codecs.
- Missing capability APIs and conservative VP8 fallback.
- Sender/receiver intersection.
- Different send and receive capability sets.
- Listen-only participants.
- Camera-disabled participants who still receive video.
- Audio-only participants.
- VP8 fallback and no-common-codec selection.
- Applying a selected codec to sender and receiver transceivers without SDP munging.\n- Per-device MediaCapabilities encoder suitability at the actual publishing profile.\n- Missing/rejected MediaCapabilities queries and conservative handling.
- Protocol validation for bounded codec capability lists.
- WebRTC stats attribution by negotiated codec, including missing codec identifiers.

### Browser/device integration matrix

The browser tests now include a two-peer loopback negotiation in Chromium. It selects VP8,
renegotiates to an advanced codec actually exposed by that browser (VP9 preferred, AV1 if VP9
isn't exposed), and reads the negotiated codec from outbound RTP stats. It then models the
room's no-common-video state by making only the video transceiver inactive, verifies Opus remains
the negotiated audio codec, and restores video. This exercises browser SDP/codec negotiation and
audio continuity, but it is still a loopback peer test rather than a test against Cloudflare's SFU
or the room worker's capability protocol.

The media-input browser tests verify that choosing a camera sends an exact `deviceId` constraint
and that a device disappearing during a deliberate switch does not silently open the default
camera. The in-call `CallHealth` controls already expose separate microphone and camera selectors;
the selected device IDs are retained locally. See "Selecting media inputs and future video
sources" above for the screen-sharing design boundary.

A Chromium browser test in `room-voice-codecs.svelte.test.ts` uses a real canvas-captured
`MediaStreamTrack` and `RTCRtpSender` with two simulcast encodings. It changes the same track
from landscape to portrait dimensions, applies the updated sender parameters, and verifies that
the audio transceiver and Opus codec remain in a fresh offer. This verifies browser API behavior
and sender parameter updates, but is not a two-peer SFU negotiation test and does not prove
AV1/VP9 end-to-end negotiation.

The repository's existing E2E suite does not establish real cross-browser WebRTC codec negotiation.
Run the full matrix below in a dedicated browser/device harness before enabling VP9 or AV1 by
default. Record the actual negotiated codec from `RTCPeerConnection.getStats()`, not just
`getCapabilities()`.

| Scenario | Expected result |
| --- | --- |
| All peers support VP9 and VP8 | One VP9 room codec |
| One peer lacks VP9 | Room uses VP8 |
| One peer lacks AV1 but supports VP9 | AV1 is not selected |
| Listen-only peer lacks selected decoder | Room downgrades |
| Audio-only peer receives no video | Does not force video downgrade |
| New incompatible peer joins | Existing peers restart onto the common codec |
| Peer leaves or reconnects | Selection is recalculated without stale capability state |
| Peer moves to a breakout | Source and destination rooms negotiate independently |
| Codec restart fails | Audio remains available; video failure is visible and recoverable |
| No common codec, then compatibility returns | Camera capture is released while video is unavailable and reacquired after renegotiation |
| Camera rotates while the same track remains live | Track settings report new dimensions; after two stable polls, sender simulcast scales update without renegotiation and Opus remains active |
| User selects an external camera | Exact selected `deviceId` is requested; active microphone selection is untouched |
| Selected camera disappears during a deliberate switch | Switch reports an error and does not silently substitute the default camera |
| Video codec changes during peer renegotiation | Outbound RTP stats report the newly negotiated codec; Opus remains negotiated |
| Room has no common video codec | Video transceiver becomes inactive while Opus continues; video is restored when a codec becomes available |
| Browser reports unchanged track dimensions during rotation | No speculative scale change; record device/browser behavior for physical-device compatibility |
| Browser rejects a live simulcast scale update | Existing call and Opus continue; orientation update retries on a later poll |

Test Chromium, Firefox, and WebKit where supported, on representative desktop and physical mobile
devices. Include older iOS Safari and lower-powered Android devices; advertised support alone does
not prove real-time encoding performance.

## Performance measurements

At matched resolution, frame rate, and visual quality, collect:

- Actual inbound and outbound byte deltas per participant-minute.
- Negotiated codec from WebRTC stats (`codecId` linked to codec stats).
- Frames encoded/decoded, frames dropped, frame rate, and encode time where exposed.
- CPU and battery/thermal observations on physical mobile devices.\n- Runtime encoder overload signals and profile/codec downgrade frequency.
- Join-to-first-video time and codec-switch interruption duration.
- ICE/connection failures and recovery success.

Report median and p95 by browser/device class. Compare egress savings against publisher upload,
CPU, battery, and latency. Do not enable AV1 by default based only on advertised capability.

## Multi-codec experiment (later)

Only after the single-codec baseline is reliable, test publishing multiple codec families from one
camera source and routing exactly one compatible version to each subscriber. Measure whether the
egress reduction outweighs additional encoders, publisher upload, device load, and subscription
startup latency. Cloudflare SFU ingress being free does not eliminate those client-side costs.


## Multi-codec publication proof of concept (not enabled in the room)

### Question and hypothesis

Can a publisher provide more than one encoded version of the same camera feed so that each recipient receives one codec it can decode efficiently, reducing SFU egress without making every participant use the least-efficient common codec?

The experiment is not enabled in production. The current room-wide codec negotiation and existing simulcast path remain unchanged.

### POC scope

- Publish a VP8 compatibility variant plus **at most one** advanced variant per camera. Prefer VP9 for the first experiment; use AV1 only as a later comparison when the device's actual encoder preflight and runtime measurements justify it.
- Do not publish VP8 + VP9 + AV1 simultaneously in the first experiment. Two encoders are already a meaningful increase in CPU, battery, heat, and publisher uplink.
- Give each variant a distinct publication name, for example `camera-vp8` and `camera-vp9`, while keeping the same logical camera/source identity in application state.
- Select exactly one variant per recipient, using that recipient's **receive** capabilities and an explicit preference order. VP8 is the fallback when available.
- If no offered variant is decodable, do not subscribe that recipient to video; keep Opus audio and the existing no-video fallback behavior.
- Never subscribe a recipient to two codec variants of the same logical camera. A codec switch closes the old subscription and requests the replacement through the room's existing serialized per-session SFU mutation queue.
- Preserve existing room privacy, moderation, visibility, camera-off, spotlight, budget and cleanup decisions. Codec selection must happen only after the room has decided that the recipient is authorized to receive that camera.
- Keep existing simulcast layers within each codec publication as a separate concern. The first POC should initially compare one fixed camera profile per codec to isolate codec savings; layer tuning follows separately.

### Publisher eligibility and safety

- VP8 must be available as the compatibility publication for this POC. If it is not, do not start the experiment.
- Add one advanced variant only if sender capability and the profile-specific MediaCapabilities preflight both pass.
- Start with VP9. AV1 is a later trial, not an additional simultaneous encoder in the first pass.
- Enforce a maximum of two active camera encoders per publisher for the experiment.
- Use the existing runtime outbound-RTCPeerConnection stats and CPU-overload hysteresis. If either encoder is CPU-limited, reduce the publishing profile first; if sustained overload remains, stop the advanced publication and retain VP8.
- Do not treat `powerEfficient` as a hard gate, but record it as a device-energy signal. Do not persist device model identifiers.
- A publisher that cannot sustain the extra encoder must continue on the existing single-codec path without blocking voice or the camera.

### Recipient routing

The pure policy in `room-voice-multicodec.ts` currently defines and tests:
- Publisher variant planning: VP8 plus at most one suitable advanced codec.
- Recipient selection: one available variant that the recipient can decode, with VP8 fallback.
- No selection when no offered variant is decodable.
- Egress estimation from the selected variant bitrate, not the sum of all publisher variants.

This is policy scaffolding only. It is **not yet wired** to `voice-ready`, published-track metadata, `wantedTracks()`, or Cloudflare SFU track requests. Before wiring it, the protocol must carry a validated mapping from logical source to per-codec track name and codec, and the room must persist publication readiness independently for each variant. Do not infer a track's codec from its name or assume that successful session negotiation means every publication is ready.

### Cost and measurement methodology

Compare two treatments using the same participants, camera source, frame size, frame rate, room topology and observation window:

1. Baseline: current single-codec room behavior.
2. Treatment: VP8 + one advanced publication, with each receiver subscribed to exactly one variant.

Record per publisher:
- bytes sent by codec/publication, frames encoded, total encode time, frames per second and dropped frames;
- CPU limitation duration/reason, encoder profile, and whether the advanced publication was disabled;
- total camera uplink bytes and number of active encoders.

Record per recipient:
- bytes received by codec/publication, frames decoded/dropped, freeze duration and rendered frame rate;
- selected variant and reason for selection;
- total inbound video bytes across all camera sources.

Record room-level:
- SFU egress bytes from receiver-side inbound RTP counters, aggregated across recipients;
- publisher upload bytes separately (not counted as SFU egress);
- subscription count and any overlap period during codec switches;
- voice continuity and time to recover after a failed/removed variant.

Use counter deltas over matched windows, not lifetime totals. Prefer actual receiver-side bytes and Cloudflare usage reports for billing reconciliation. WebRTC `bytesReceived` includes RTP payload/transport accounting according to browser implementation and is not an exact invoice meter; document the difference. Do not use configured target bitrate as measured egress.

A useful initial success gate is:
- no recipient receives both codec variants for the same camera after the switch settles;
- no regression in audio continuity or room authorization;
- no sustained CPU-limited publisher or material frame-drop increase versus baseline;
- measurable aggregate egress reduction after accounting for all recipients;
- added publisher upload and encoder cost remain acceptable on the weakest supported phone class.

### Rollout stages

1. Unit-test policy and estimator (added in this PR).
2. Add protocol and persisted publication metadata behind a disabled feature flag; keep current routing as default.
3. Implement a single-publisher/two-recipient Cloudflare integration test: one VP9-capable receiver and one VP8-only receiver. Verify each receives exactly one correct variant and audio remains Opus.
4. Add switch tests for receiver capability changes, advanced publication failure, publisher overload, camera-off, leave/rejoin, room moves, and cleanup retries.
5. Run controlled device tests on representative Android/iOS hardware, including low-end devices and thermal/battery observation.
6. Enable for a small internal cohort only after the above; compare measured egress and device cost against the baseline. Keep a kill switch that returns rooms to current single-codec negotiation.

### Explicit non-goals for this POC

- No SFU transcoding; Cloudflare forwards the publication selected by the application.
- No three-codec simultaneous publishing.
- No multi-codec screen-share implementation.
- No change to Opus audio.
- No production routing change until Cloudflare integration and real-device evidence exist.

References:
- Cloudflare simulcast and per-subscriber layer selection: https://developers.cloudflare.com/realtime/sfu/features/simulcast/
- Cloudflare sessions, publications and subscriptions: https://developers.cloudflare.com/realtime/sfu/concepts/sessions-tracks/
- Cloudflare track API and per-session mutation ordering: https://developers.cloudflare.com/realtime/sfu/api/
- Cloudflare codec support and current limits: https://developers.cloudflare.com/realtime/sfu/platform/limits/
