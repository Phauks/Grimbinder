# Voice codec negotiation and performance test plan

## Scope and rollout order

This work starts with one negotiated video codec per voice room. It does not publish multiple codec
families, transcode media, or change the production codec preference yet.

1. Detect local send and receive capabilities.
2. Advertise capabilities during room join and calculate a common room codec.
3. Apply the selected codec consistently to publisher and subscriber negotiation.
4. If a new participant cannot use the current codec, coordinate a room-wide fallback/restart.
5. Add browser/device integration tests and collect real negotiated codec and bitrate measurements.
6. Only after the single-codec flow is stable, compare it with multi-codec publishing.

The pure capability and selection primitives are in room-voice-codecs.ts; their unit tests are
in room-voice-codecs.test.ts.

## Selection rules

- The codec must be supported for encoding by every participant who publishes video.
- The codec must be supported for decoding by every participant who receives video.
- Listen-only participants still constrain decoding.
- A camera-disabled participant still constrains decoding if they receive other participants' video.
- A participant who neither publishes nor receives video does not constrain the codec.
- VP8 is the compatibility fallback. The experimental preference order is VP9, AV1, then VP8;
  this is a test order, not a claim that VP9 is always faster or better than AV1.
- If no common codec exists, keep audio available and do not silently force an incompatible video codec.

## Required automated tests

### Capability and policy unit tests

- MIME type normalization and unsupported codecs.
- Missing capability APIs.
- Sender/receiver intersection.
- Different send and receive capability sets.
- Listen-only participants.
- Camera-disabled participants who still receive video.
- Audio-only participants.
- VP8 fallback and no-common-codec handling.
- Participant leave/rejoin and independent breakout-room selection (once room state integration lands).

### Browser integration matrix

Run Chromium, Firefox, and WebKit where supported, on representative desktop and mobile devices.
Record actual negotiated codecs rather than relying only on getCapabilities().

| Scenario | Expected result |
| --- | --- |
| All peers support VP9 and VP8 | One VP9 room codec |
| One peer lacks VP9 | Room uses VP8 |
| One peer lacks AV1 but supports VP9 | AV1 is not selected |
| Listen-only peer lacks selected decoder | Room downgrades |
| Audio-only peer receives no video | Does not force video downgrade |
| New incompatible peer joins | Existing peers coordinate a safe downgrade |
| Peer leaves | Only its room's selection is recalculated |
| Peer moves to a breakout | Source and destination rooms recalculate independently |
| Codec restart fails | Audio remains available; video is disabled rather than black-holed |

## Performance measurements

For each codec, at matched resolution, frame rate, and visual quality, collect:

- Actual inbound and outbound bytes per participant-minute.
- Negotiated codec from WebRTC stats (codecId linked to codec stats).
- Frames encoded/decoded, frames dropped, frame rate, and encode time where exposed.
- CPU and battery/thermal observations on physical mobile devices.
- Join-to-first-video time and codec-switch interruption duration.
- ICE/connection failures and recovery success.

Report median and p95, split by browser/device class. Compare egress savings against publisher upload,
CPU, battery, and latency. Do not enable AV1 by default based only on advertised capability.

## Multi-codec experiment (later)

Only after the single-codec baseline is reliable, test publishing multiple codec families from one
camera source and routing exactly one compatible version to each subscriber. Measure whether the
egress reduction outweighs additional encoders, publisher upload, device load, and subscription
startup latency. Cloudflare SFU ingress being free does not eliminate those client-side costs.
