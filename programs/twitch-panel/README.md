# The viewer panel on Twitch

What viewers open under a stream, over it or on their device: the streamed game's script, votes and players, with chat's guesses. Twitch hosts its files, so a change here reaches viewers only after Twitch has reviewed a new version ([8 to 14 days](https://dev.twitch.tv/docs/extensions/reviews/)).

- The streamer's own device sends the game (`src/lib/features/twitch/viewer-panel.ts`), packed by `src/lib/core/twitch/panel.ts`. Twitch passes it on, and the characters' pictures are packed with the panel, so a viewer's device never asks our server for anything.
- It is emptied when the stream or the game ends, the streamer disconnects or their page closes. A game not heard of for 15 minutes is hidden; a streamer's device says it goes on every 5.
- Twitch takes it only with a key signed with the panel's secret. `worker/twitch-panel.ts` signs one for the streamer's own channel, once Twitch says whose channel it is.
- The panel shows no more than the stream's page does: someone who said no to streaming is a number.

`npm run twitch:panel` builds it and packs `build/twitch-panel.zip`. `e2e/twitch-panel.e2e.ts` tests the built files with a stand-in for Twitch.

## Setting it up on Twitch

1. On [Twitch's developer console](https://dev.twitch.tv/console/extensions), choose Create Extension. The name can't have "Twitch" or "Extension" in it.
2. Types: Panel (height 500), Video Component and Mobile.
3. Asset Hosting: `viewer.html` for each viewer path, `config.html` for the Config Path. Leave the Live Config Path empty.
4. Capabilities: Extension Configuration Service. Leave every allowlist empty: it fetches nothing from elsewhere.
5. Files: upload `build/twitch-panel.zip`, then Move To Hosted Test.
6. Put the extension's Client ID in `TWITCH_PANEL_ID` (`src/lib/core/twitch/open.ts`). It is public.
7. Set its secret (Extension Settings, Extension Client Configuration, Key) with `npx wrangler secret put TWITCH_PANEL_SECRET`. Never put it in the repository or a chat.
8. Install it on your own channel and stream a game with Viewer panel on.

## For Twitch's review

Reviewers test without a game of ours running, so the setup page shows a made-up one. For Walkthrough Guide and Change Log:

```markdown
# Changelog v1.0.0

## Change Log

First version. Shows viewers the social deduction game being streamed: its script, votes and players.

## Testing instructions

1. Install the extension and open its configuration page.
2. Choose "Show a made-up game".
3. Activate it as a panel (or a video component) and open the channel page.
4. Script lists the characters, Votes the nominations, and Players who is alive with chat's guesses.
5. On the configuration page, choose "Clear it". The panel says "No game right now".

No account outside Twitch is needed. In real use the streamer's own app sends the game through Extension PubSub and the Configuration Service.

## Additional info

The code is not minified. The panel makes no requests to any other site.
```
