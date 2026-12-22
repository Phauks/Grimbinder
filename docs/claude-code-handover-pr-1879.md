# Claude Code handover — PR #1879

PR: https://github.com/Phauks/Grimbinder/pull/1879  
Branch: `codex/room-aware-sfu-cost-optimizations`  
Base: `beta`  
Handover baseline head: `19ad69843f31b207e412ad417ee8ef6d1866a11c`

## Review objective

Independently review this draft PR for correctness, regressions, lifecycle safety, protocol compatibility, cost behavior, and test quality. Treat the code as untrusted until reviewed. Do not merge or deploy as part of review. The intended release gate is maintainer approval after Claude Code findings are addressed.

## What this PR currently contains

1. Result-aware Cloudflare SFU track and transcription-adapter cleanup, including bounded retry and Durable Object alarm coordination.
2. Account usage-budget enforcement that fails closed for video when usage is unknown and stops local camera publishing when disallowed.
3. Room-wide single-video-codec negotiation using active publishers' encoder and all receivers' decoder capabilities, with explicit no-common-video behavior while Opus audio remains available.
4. Encoder preflight across two simulcast layers and both landscape/portrait profiles, runtime CPU-overload adaptation, and a bounded advanced-codec recovery probe.
5. Orientation-aware simulcast scaling, exact selected-camera switching, and browser-level tests for sender behavior and codec renegotiation.
6. Experimental multi-codec policy/measurement scaffolding in `src/lib/core/sync/room-voice-multicodec.ts` and its tests.

## Critical scope boundary: multi-codec POC is not production routing

The multi-codec addition is deliberately incomplete and must not be mistaken for live functionality:

- It plans VP8 plus at most one suitable advanced publication (VP9 preferred; AV1 is later/experimental).
- It selects exactly one available variant for a recipient and estimates per-recipient egress.
- It is not connected to `voice-ready`, published-track metadata, `wantedTracks()`, room publication lifecycle, or Cloudflare track requests.
- Existing room-wide codec negotiation remains the production path.
- Do not enable multi-codec publishing or route recipients to variants until the protocol, publication registry/readiness, cleanup, authorization, and real SFU integration coverage are implemented.

The next engineering step, if the POC is accepted, is a separately reviewed, feature-flagged protocol/runtime increment: validated logical-source + codec + track-name + publisher-session metadata; readiness and cleanup per variant; recipient selection after privacy/moderation/visibility/budget checks; and serialized per-session SFU subscription replacement. One recipient must never receive two codec variants for the same logical camera. A missing compatible video variant must not interrupt Opus.

## Highest-priority review checklist

### A. Lifecycle and cleanup correctness
- Verify Cloudflare close/update semantics and ensure local state is retained until remote closure is confirmed.
- Inspect retry scheduling, bounded backoff, alarm multiplexing, room expiry, and manual shutdown races.
- Check duplicate close requests, partial batch failures, stale session IDs, reconnects, and Durable Object restart behavior.
- Confirm failed cleanup cannot leak tracks/adapters indefinitely and retries cannot close a newly reused resource.

### B. Room codec negotiation and protocol
- Trace `voice-ready`, `voice-codec`, `voice-codec-overloaded`, capability refresh, membership changes, listen-only members, and reconnect.
- Verify sender and receiver capability intersection is correct for every active participant.
- Confirm `codec: null` is represented and handled consistently end-to-end; no implicit VP8 fallback may re-enable video when no common codec exists.
- Verify audio transceivers/subscriptions remain available when video is disabled.
- Check runtime-rejected codec state is scoped correctly, survives reconnect as intended, and recovery probing cannot flap.

### C. Device preflight and runtime adaptation
- Review MediaCapabilities query MIME/codec strings and browser compatibility, including Firefox query spelling.
- Validate the four profiles are actually representative and understand that separate preflight queries do not prove simultaneous simulcast encoder capacity.
- Check stats sampling timers, teardown, missing stats, counter deltas, CPU-vs-bandwidth classification, and hysteresis.
- Verify profile reductions are monotonic and preserve unrelated sender parameters; confirm fallback only occurs after profile adaptation.
- Confirm orientation polling does not create timer leaks or repeated `setParameters()` churn; test mobile camera APIs that keep fixed dimensions.

### D. Camera selection and browser tests
- Confirm exact device constraints are applied only to the intended media kind and a failed switch leaves the active sender and other selected input unchanged.
- Review permission denial, device removal, `devicechange`, default-device behavior, and replacement-track cleanup.
- Distinguish synthetic browser tests from physical iOS/Android validation and from Cloudflare SFU integration tests.

### E. Multi-codec POC policy and economics
- Confirm the planner never returns more than VP8 + one advanced codec and never selects an unavailable/invalid variant.
- Verify per-recipient selection is exactly one variant and egress arithmetic uses selected bitrate, decimal GB, and viewer-hours consistently.
- Challenge assumptions around VP9/AV1 bitrate savings; there are no measured codec benchmarks in this PR.
- Account separately for publisher uplink, extra encoder CPU/thermal/battery, receiver decode cost, and actual SFU egress.
- Receiver `bytesReceived` is a comparative signal, not an exact billing meter; reconcile with Cloudflare usage/billing data.

## Validation status and limitations

- Tests and browser test cases have been added, but this handover does not claim they have been executed successfully.
- CI was intentionally not run or polled during this development pass, per maintainer direction.
- The two-peer browser loopback test is not a Cloudflare SFU integration test.
- Synthetic canvas rotation coverage does not replace physical Android/iOS camera rotation tests.
- No measured AV1/VP9 device performance or production billing savings are claimed.
- Before merge/release, run the repository verification suite and browser matrix; add physical-device and real Cloudflare SFU integration evidence.

## Suggested review output

Please return:
1. **Blocking findings** with file/line, concrete failure scenario, and proposed fix.
2. **High/medium/low findings** separately; avoid speculative style-only comments.
3. Protocol/lifecycle sequence diagrams or traced call paths for any suspected race.
4. Test gaps, including the smallest reproducible regression tests.
5. A clear verdict: safe to merge after fixes / not safe to merge, with reasons.

Do not silently broaden scope or wire the multi-codec POC into production during review. Keep all changes on this feature branch and leave the PR unmerged until maintainer approval.
