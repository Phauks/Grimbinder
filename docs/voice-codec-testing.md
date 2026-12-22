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
- VP8 is the compatibility fallback. VP9-before-AV1 is an experiment order, not a claim that VP9
  is always faster or more efficient.
- If capability APIs are missing, the client advertises VP8 as its conservative baseline.
- A no-common-codec state is currently resolved to VP8 by the room policy; a future hardening step
  should explicitly disable video while preserving Opus if a peer genuinely cannot use VP8.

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
- Applying a selected codec to sender and receiver transceivers without SDP munging.
- Protocol validation for bounded codec capability lists.
- WebRTC stats attribution by negotiated codec, including missing codec identifiers.

### Browser/device integration matrix

The repository's existing E2E suite does not establish real cross-browser WebRTC codec negotiation.
Run this matrix in a dedicated browser/device harness before enabling VP9 or AV1 by default.
Record the actual negotiated codec from `RTCPeerConnection.getStats()`, not just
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

Test Chromium, Firefox, and WebKit where supported, on representative desktop and physical mobile
devices. Include older iOS Safari and lower-powered Android devices; advertised support alone does
not prove real-time encoding performance.

## Performance measurements

At matched resolution, frame rate, and visual quality, collect:

- Actual inbound and outbound byte deltas per participant-minute.
- Negotiated codec from WebRTC stats (`codecId` linked to codec stats).
- Frames encoded/decoded, frames dropped, frame rate, and encode time where exposed.
- CPU and battery/thermal observations on physical mobile devices.
- Join-to-first-video time and codec-switch interruption duration.
- ICE/connection failures and recovery success.

Report median and p95 by browser/device class. Compare egress savings against publisher upload,
CPU, battery, and latency. Do not enable AV1 by default based only on advertised capability.

## Multi-codec experiment (later)

Only after the single-codec baseline is reliable, test publishing multiple codec families from one
camera source and routing exactly one compatible version to each subscriber. Measure whether the
egress reduction outweighs additional encoders, publisher upload, device load, and subscription
startup latency. Cloudflare SFU ingress being free does not eliminate those client-side costs.
