# The Midnight Saloon

A touch-first app for hosting and playing games, at a table or online, written in TypeScript and Svelte 5 and hosted on Cloudflare Workers. It is a clean-room rewrite inspired by Pocket Grimoire; no Pocket Grimoire code is used.

## Stack

- SvelteKit 3 + Svelte 5 (runes) + TypeScript 6, built with `@sveltejs/adapter-static` as a client-rendered SPA.
- One Cloudflare Worker (`worker/index.ts`) serves the static build and the `/api/*` routes. Its SQLite Durable Objects are `Room` (live sync), `SharedScript` (share links), `AccountUser` and `AccountEmail` (accounts) and `ReportBox` (in-app reports), among others. Config: `wrangler.jsonc`.
- Vitest for unit and component tests; Playwright for touch e2e tests on an emulated phone and tablet against the real Worker under `wrangler dev`.

## Layout

```
src/lib/core/      pure TypeScript game rules (no Svelte, no DOM; enforced by ESLint)
  protocol/        what the app and the server both read: addresses, messages and limits
  data/games/      the game that comes with the app, Last Orders: the same file as on the Workshop
  data/ruleset/    a game's rules as data: its ports (setup, day vote, wins, words); the main
                   game's are in main-game.json
  rules/           game rules by area: night, day, setup, abilities, jinxes, game-end, savant,
                   reminders; import each file directly, there is no barrel
src/lib/features/  Svelte feature modules (setup, grimoire, night, ...)
src/lib/ui/        touch primitives, theme tokens, fonts, icons, setting rows; Ark UI is only imported here
src/routes/        thin SvelteKit routes that compose features
worker/            Cloudflare Worker entry and Durable Objects
e2e/               Playwright tests (`*.e2e.ts`)
scripts/           Node scripts run as TypeScript (checks and generators)
static/data/       pictures and flags the app serves as files (generated)
```

## Commands

| Command                                      | What it does                                                                                                                       |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                                | Vite dev server (no Worker)                                                                                                        |
| `npm run preview`                            | Build, then run the app and shared data Workers locally with `wrangler dev` on port 8787                                           |
| `npm run check`                              | svelte-check for the app, tsc for the Worker                                                                                       |
| `npm run lint`                               | Prettier + ESLint (including module-boundary rules) + hex-colour check                                                             |
| `npm run icons`                              | Regenerate the bundled icon modules after editing the icon catalogue                                                               |
| `npm run test:unit -- --run`                 | Vitest (node, browser, lint-rule and server projects)                                                                              |
| `npm run test:e2e`                           | Playwright touch tests (phone + tablet)                                                                                            |
| `npm run test:e2e:area -- <area>`            | One area of the touch tests (`e2e/areas.ts`: board, rules, rooms, day, app, deployed, scripts); CI runs each area as its own check |
| `npm run verify`                             | check and lint side by side, then unit tests; the pre-push hook in `.githooks` runs it, then the page size check                   |
| `npm run main-game`                          | Rewrite the main game's rules (`ruleset/main-game.json`) after changing its file                                                   |
| `npm run licences`                           | Rewrite the code libraries and licences on Credits after adding a library to the site or the apps; needs Cargo and Go              |
| `npm run bots -- <room code> [--players 15]` | Fake players' phones join a live room and play along (see [Room bots](#room-bots))                                                 |

If Chromium is already installed somewhere (for example a sandbox), set `PLAYWRIGHT_CHROMIUM_PATH` to its executable instead of running `npx playwright install`.

## Rules tests

A game's own tests are data beside it, so a Workshop item carries its tests with it (M100). The games the unit tests play keep theirs in `src/lib/core/testing/games/<game>.tests.json`, which the app never loads. That includes the main game's, which is the only one that comes with the app.

A test sets a `cast`, runs `steps` (deaths, reminders, nominations, votes, or any engine command with `do`), then checks answers from the probes in `src/lib/core/item-tests/probes/` (one file per engine question, named after the engine function). The format is in `src/lib/core/item-tests/format.ts`. A question no probe asks yet is a new probe file. A game of elections has steps and probes of its own, in `src/lib/core/item-tests/elections.ts`. A test still to be written carries `waits` with the reason.

`src/lib/core/testing/games/games.test.ts` runs every tests file.

## Server tests

The server has its own tests, `worker/**/*.test.ts`: the `worker` Vitest project runs them inside workerd, Cloudflare's runtime, with [`@cloudflare/vitest-plugin`](https://developers.cloudflare.com/workers/testing/vitest-integration/), against the real routes and Durable Objects of both Workers. They use local, empty storage and never reach Cloudflare. `worker/testing/client.ts` has a signed-in device and a room's phones to write one with; `npx vitest --run --project worker` runs them alone. What the server refuses, stores or sends to whom is tested there rather than through a screen.

## Room bots

`scripts/room-bots.ts` fakes players' phones to test live rooms with up to a room's 40 phones (`MAX_MEMBERS`). The bots live in `scripts/lib/room-bots` (the connection, what a bot answers, the checks and the fake Storyteller). Each bot speaks the room protocol (`src/lib/core/sync/room-protocol.ts`) over its own WebSocket, as the app does, and answers like a player: it names itself, claims an open seat (or moves its own while seating is open), taps its number in a count off, holds to see its character, votes as a spectator or on the next script, and rates the game when it ends. Every few seconds it checks what all the phones see together (two phones in one seat, a character sent to a phone with no seat).

- `npm run bots -- 482913 --players 15` joins bots to a room you run from your own Storyteller device, until Ctrl+C or `--minutes`. A join link works in place of the code.
- `npm run bots -- --storyteller --players 40 --seats 15` also fakes the Storyteller: it opens a room, plays a whole game through it, prints each step with ✓ or ✗ and exits 1 if one fails. Players past `--seats` stay spectators.
- `--site http://localhost:8787` for `npm run preview` (the default is the app's own site), `--flaky` makes phones lock their screen now and then, `--think <ms>` sets the longest pause before a bot answers.

Joins count against the room join limit (60 a minute per address, `wrangler.jsonc`), so bots queue for turns. The **Room bots** workflow runs the same script from the Actions tab or the GitHub app, so a room can be filled from a phone.

## Deploying

Cloudflare [Workers Builds](https://developers.cloudflare.com/workers/ci-cd/builds/) builds and deploys straight from this repository, so there is no deploy workflow or API token in GitHub:

- `main` is the one branch (Trevor, 2026-12-18): every change lands on it through a pull request, and every push to it deploys production. The `the-midnight-saloon` Worker's build command is `if [ "$WORKERS_CI_BRANCH" = main ]; then npm run build; else echo "Skipped: only main builds"; fi` and its deploy command `npx wrangler deploy`;
- each of those builds starts with the core's tests (`scripts/test-before-deploy.ts`) and stops there when one fails, so a `main` with broken rules isn't deployed. The version before stays live until `main` is fixed;
- the end of each of those builds puts its app files in the `the-midnight-saloon-build-files` bucket (`scripts/keep-build-files.ts`), so the old version and the new can hand out each other's while the deploy arrives (`worker/kept-build-files.ts`);
- the shared data Worker `the-midnight-saloon-data` deploys at the end of the same build, before the app, and only when its bundled code or its config differs from what is live (`scripts/deploy-beside.ts`); it has no Workers Build of its own. To deploy it by hand: `npx wrangler deploy -c wrangler.data.jsonc`;
- the backup maintenance page `the-midnight-saloon-closed` (`wrangler.closed.jsonc`, `worker/closed/`) deploys the same way and has no address until it is needed (Maintenance, below);
- the public status page `the-midnight-saloon-status` (`wrangler.status.jsonc`, `worker/status/`) deploys the same way (Status page, below);
- the picture checker `the-midnight-saloon-pictures` (`wrangler.pictures.jsonc`, `worker/picture-check/`) deploys the same way. It says how likely a picture is sexual, with [NSFWJS](https://github.com/infinitered/nsfwjs)'s small model in the Worker itself, so no picture goes to another company. The data Worker asks it about the pictures people choose to show others (`worker/pictures/`), so it deploys first. `npm run pictures:model` writes its model;
- the voice Worker `the-midnight-saloon-voice` (`wrangler.voice.jsonc`, `worker/voice/`) makes the narrator's lines in Bella's voice in a [Container](https://developers.cloudflare.com/containers/) and keeps each in the `the-midnight-saloon-voice` bucket, which deletes them after 90 days. It deploys from `main` with `npx wrangler deploy -c wrangler.voice.jsonc`, only when `worker/voice/`, `src/lib/core/voice/` or its config changes, because that build also builds the container's image. The app's own deploy names it in a service binding, so it has to exist first. `npm run preview` runs without it, and the narrator uses the device's own voice. To try the container alone: `docker build -t voice worker/voice/container && docker run -p 8080:8080 voice`, then POST `{"voice":"af_bella","speed":0.95,"text":"Night falls."}` to `/line`;
- `static/.well-known/assetlinks.json` names the Android apps that may show the site full screen, with no address bar ([Digital Asset Links](https://developer.android.com/training/app-links/verify-android-applinks)). The one there now is a test app for trying calls, on nobody's store; the real app's id and key take its place;
- other branches build and deploy nothing. The `previews` block in `wrangler.jsonc` is kept for a [Worker Preview](https://developers.cloudflare.com/workers/previews/) made by hand (`npx wrangler preview`), which gets its own URL and its own Durable Object storage on the same Worker.

Nothing deletes a Preview when its branch merges, so a branch Preview that slips through keeps its ten Durable Object namespaces for good. The `Preview cleanup` workflow (`scripts/delete-old-previews.ts`) deletes every Preview except beta's when a PR closes and every six hours. It needs the repository secret `CLOUDFLARE_API_TOKEN`, a Cloudflare API token with Workers Scripts: Edit; without it the workflow does nothing. Run it by hand from the Actions tab, with "dry run" to only list what it would delete.

GitHub Actions (`.github/workflows/ci.yml`) only runs checks and tests.

### Rolling back

Undo a broken deploy with a new commit that reverts the change, merged like any other. Don't use Cloudflare's rollback in the dashboard or `wrangler rollback`:

- Phones keep the build they have for hours, and saved games are never converted. An older build refuses a game a newer one saved, and its Refresh finds nothing newer, so `SAVED_GAME_VERSION` (`src/lib/core/engine/saved-game-version.ts`), `ROOM_PROTOCOL` and `MIN_ROOM_PROTOCOL` (`src/lib/core/sync/room-version.ts`) never go down. A revert keeps them as they are; CI fails a pull request that lowers one (`scripts/check-versions.ts`).
- Cloudflare refuses a rollback to a version before a Durable Object migration ([Rollbacks](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)), and `wrangler.jsonc` has several.

### Maintenance

An admin closes the site for a while in the app: Server, then Maintenance. It starts now, within the hour, or on a date and time up to a year ahead, and can be moved until it starts; it always takes an admin to open the site again. People using the app are told from a day before, and people in an online game from an hour before. Once closed, everyone else gets a message over the whole app instead, with Continue offline for what works without the server, and games on one device are never interrupted. The Worker refuses `/api/` with a 503, except for signing in, admins, payment notices and, unless they are paused, online games already going (`worker/maintenance.ts`).

The plan is the `maintenance` entry of the KV namespace `the-midnight-saloon-site`. When the app's own admin page is what broke, add that entry in Cloudflare's dashboard (Storage & Databases, Workers KV) with any value, such as `on`, and delete it to open again. A change takes up to a minute to reach everywhere ([How KV works](https://developers.cloudflare.com/kv/concepts/how-kv-works/#consistency)). Previews have no such namespace, so a fix can be tried on one meanwhile.

When the whole server is broken, so that even that does nothing, put the backup page in front of it. It is a Worker of its own that uses nothing of the app's, and a route goes before the app's Custom Domain ([Routes](https://developers.cloudflare.com/workers/configuration/routing/routes/)):

1. In Cloudflare's dashboard, open Workers & Pages, then `the-midnight-saloon-closed`, Settings, Domains & Routes, Add, Route.
2. Choose the zone `themidnightsaloon.com`, type the route `themidnightsaloon.com/*` and add it. Everyone gets the page, admins too, and an app already on a device opens with its own message.
3. Delete that route to open the site again.

### Status page

`status.themidnightsaloon.com` shows whether the site works, each part's last 90 days and the history of what went wrong. It is a Worker of its own, `the-midnight-saloon-status`, so it answers when the app's server doesn't; an outage of all of Cloudflare can still take it down. Its address is a [Custom Domain](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) set in Cloudflare (Workers & Pages, `the-midnight-saloon-status`, Settings, Domains & Routes), not in its config.

Every minute it asks the site from outside for its front page and for `/api/health/accounts`, `/api/health/rooms` and `/api/health/calls` (`worker/health.ts`). What fails is asked again after 5 seconds, and a part counts as down from its first of two failed checks in a row. The problem closes by itself after two good ones (`src/lib/core/status/status.ts`). Time under maintenance, as the app's Maintenance tab sets it, is shown apart and left out of the uptime. The backup page isn't: that is for a server that broke.

An open page asks for the newest results again every minute, and when Refresh is pressed; neither runs a check. Each day's bar is a button that opens what happened to that part on that day (`worker/status/day-details.ts`, `worker/status/script.ts`).

Admins give a problem a title and write what happened in the app: Server, then Status page. The app's server passes it on through its `STATUS` service binding, which nobody else can reach.

### Load

Server, then Load, shows admins how busy the server is: requests, slow and failed answers, the busiest parts, and how close Cloudflare's limits are. The figures are Cloudflare's own, read with the `CF_ANALYTICS_TOKEN` the call data uses (`worker/load.ts`), so they are a few minutes late and there are none in a local run or a Preview. The month's requests and writes are the whole Cloudflare account's, because what the plan includes is shared by everything on it; the tab counts this app's own use and says the shared total under it. The status page's checks (once a minute) and the load check are left out of the requests shown, counted by the room `health check` that only they ask, but not out of what decides a warning.

Every five minutes the app's server looks at the last 15 minutes (`worker/load-check.ts`). It emails every owner and admin when something is slow, failing or close to a limit, and again when that is over: after two good checks in a row. Fewer than 50 requests say nothing. A month's allowance is emailed about once. Warning emails on the tab says what counts as slow, failing and close; that and the last check are the `load-settings` and `load-check:1` entries of the KV namespace `the-midnight-saloon-site`.

Each part's stores are listed by their Cloudflare namespace id in `worker/load-parts.ts`. A new Durable Object class counts as "Everything else" until its id is added there.

## Payments

Paid subscriptions sit behind one interface, `PaymentProvider` (`src/lib/core/payments/payment-provider.ts`), and each payment company is an adapter in `worker/payments/adapters/`. They are off, and `/api/payments` answers 404, until a provider's settings are on the `the-midnight-saloon` Worker. No card number reaches the app: people pay on the provider's own page.

To turn Stripe on, with a [sandbox](https://docs.stripe.com/sandboxes)'s keys first:

1. In Stripe, make a product with a price per plan, and an event destination (webhook) with the **Snapshot** payload at `https://<the app's address>/api/payments/notices/stripe-test` (`/stripe` with live keys) for the `customer.subscription.*` events, and `payment_intent.succeeded`, `charge.refunded`, `charge.dispute.created` and `charge.dispute.closed` for gifts.
2. Set the secrets with `npx wrangler secret put`: `STRIPE_KEY` (Checkout Sessions, Customer portal, Subscriptions and Refunds: write; Prices, Invoices, Payment Intents and Charges: read) and `STRIPE_NOTICE_SECRET` (the destination's signing secret).
3. Set the vars in `wrangler.jsonc`: `STRIPE_PRICES` (`monthly=price_...,yearly=price_...`), `STRIPE_FEES` and `STRIPE_GIFT_FEES` (below), `STRIPE_MANAGED` (`on` makes Stripe the seller, which handles sales tax: Trevor's choice, 2026-12-24) and, last, `PAYMENT_PROVIDER` (`stripe-test`, or `stripe` with live keys). Removing `PAYMENT_PROVIDER` stops new purchases and leaves the ones made running.

People can choose to cover the payment fees, which is a second, higher price for the same plan rather than a card surcharge: the same whatever they pay with, and off unless they turn it on. Set `STRIPE_FEES` to what Stripe takes (`7.1%+30` is 2.9% + 30 cents for the card, 3.5% for Managed Payments and 0.7% for subscriptions), make a second price in Stripe that leaves the plan's price after them ($5.70 for $5.00, $54.14 for $50.00), and add it after a slash: `monthly=price_.../price_...`. A second price that isn't exactly the sum people see is never offered, and the Worker's log says what it should be. It isn't offered in the UK or the European Economic Area, which ban charging for paying by card (`src/lib/core/payments/covered-fees.ts`).

A plan shared by 4 people (`src/lib/core/payments/shared-plan.ts`) is two more prices, $14.00 a month and $140.00 a year ($15.39 and $151.02 with the fees covered), named with how many it is for: `monthly-4=price_.../price_...,yearly-4=price_.../price_...`. Left out, it isn't offered. Whoever pays chooses the friends on it, up to 9 times in 30 days, and Pro ends for them with the plan. It has no free trial and can't be a gift.

Pro for a friend (`src/lib/core/payments/gifts.ts`) is one payment at the same plan's price, so it needs no price of its own. `STRIPE_GIFT_FEES` is what Stripe takes from it, `6.4%+30`: the same without the 0.7% for subscriptions. Left out, covering the fees isn't offered on gifts. A gift by email or as a link (`src/lib/core/payments/open-gifts.ts`) is the same payment: it waits for whoever opens its link first, `/your-gift#...`, and Stripe is never told the address.

Supporting the app (`src/lib/core/payments/support.ts`, the Support page) is one more monthly price for each amount, named with it in dollars: `support-10=price_...,support-25=price_...,support-50=price_...`. The amount at Stripe must be the one in the name, or it isn't offered. Giving once is one payment for any amount on the product of the first of them, handled as a gift to oneself. Left out, neither can be paid for.

The free trial of Pro (`src/lib/core/payments/trials.ts`, `worker/payments/trials.ts`) is 7 days with a card, then the monthly plan. It needs one more secret, `TRIAL_KEY`: any long random text, such as from `openssl rand -hex 32`. It turns email addresses and cards into codes that show who has had a trial without keeping either, so changing it lets everyone have one again. Without it a real site offers no trials. The var `TRIALS_A_MONTH` changes how many can start each month (100). Stripe sends no reminder before a trial this short, so the nightly job sends ours 2 days before the first payment, by email and in the app.

Ending a plan early gives back what `src/lib/core/payments/refunds.ts` says: all of a payment for 14 days, a renewal's too, and after that the whole months left of a yearly one, with sales tax and covered fees included. It goes back to the card it came from, and Stripe emails the receipt.

A sandbox's subscriptions are kept under another provider id, so they never count on a site that runs the live keys. Its card numbers are public, so on a real site only an admin can buy with one. Locally, `--var PAYMENT_PROVIDER:practice-test` sells pretend subscriptions with no other company involved.

A new provider is one adapter, one entry in `worker/payments/providers.ts` and one in the list in `adapters.test.ts`, which runs the interface's promises against every adapter. Subscriptions remember their provider, so after a switch the earlier one's go on renewing and cancelling there as long as its keys stay set.

## Discord bot

The bot posts a group's open and scheduled games in one channel of a Discord server its owner chose, and changes each post until the game is over. It runs in the `the-midnight-saloon` Worker (`worker/discord/`): there is no program to keep connected to Discord. It is off, and groups show nothing about Discord, until its first three secrets are set. On Extensions, it is listed for admins only until `DISCORD_BOT_OPEN` (`src/lib/core/discord/open.ts`) is true.

To turn it on:

1. On [Discord's developer site](https://discord.com/developers/applications), make an application and give it a name and picture.
2. Under OAuth2, add the redirect `https://<the app's address>/api/discord/added`.
3. Under Bot, turn on Public Bot (so other people can add it) and Requires OAuth2 Code Grant (so it only joins a server through the app). Leave the privileged intents off.
4. Set the secrets with `npx wrangler secret put`: `DISCORD_APP_ID` (Application ID), `DISCORD_CLIENT_SECRET` (OAuth2, Client Secret), `DISCORD_BOT_TOKEN` (Bot, Token) and `DISCORD_PUBLIC_KEY` (General Information, Public Key).
5. After that, under General Information, set the Interactions Endpoint URL to `https://<the app's address>/api/discord/commands`. Discord checks it before saving. This is for `/games`; the command itself is added the next time a group connects.

Removing the secrets stops new posts and hides the settings.

## Twitch

A streamer connects their Twitch channel on Extensions, and their own device does the rest (`src/lib/features/twitch/`): it reads chat, counts who viewers think is evil and sends the room only the totals, answers `!script`, and runs predictions and stream markers. No server of ours keeps a Twitch key. It is listed for admins only until `TWITCH_OPEN` (`src/lib/core/twitch/open.ts`) is true.

To turn it on:

1. On [Twitch's developer console](https://dev.twitch.tv/console/apps), register an application (the account needs two-factor sign-in). Its redirect URL is `https://<the app's address>/extensions/twitch` and its client type is Public, which has no secret.
2. Put its Client ID in `TWITCH_CLIENT_ID` (`src/lib/core/twitch/open.ts`). It is public.
3. Try it on a real channel, then set `TWITCH_OPEN` with the privacy policy's lines about Twitch.

The viewer panel on a channel is an extension of its own on Twitch: `programs/twitch-panel/README.md`. Extensions says nothing of it until `TWITCH_PANEL_ID` is set.

## Build info and issue reports

Every page footer shows the version, commit, branch, channel (`production`, `preview` or `local`) and build time, read at build time by `build-info.ts` from Workers Builds' `WORKERS_CI_*` variables (or git locally). **Submit feedback** opens the GitHub bug-report form with the build, page and device prefilled. Issue forms live in `.github/ISSUE_TEMPLATE/`.

## Data

The main game is one file, `src/lib/core/data/games/last-orders.game.json`, in the same format as any Workshop game: its characters with their rules, its scripts and its info tokens. `first-game.ts` beside it says which Workshop version it is. Its rules are read before the whole file has loaded, so they are kept in `src/lib/core/data/ruleset/main-game.json` too: run `npm run main-game` after changing the file. In code, `gameDataOf` (`src/lib/core/data/game-data.ts`) reads a game's file into its characters, jinxes and night order.

`static/data/icons/` holds the pictures its characters use, written from Noto Emoji by `npm run icons:characters`.

## News

Admins write the News page (`/news`) in the app, with no release: + on the page adds a post, which goes live now, on a date, or not yet. The posts are one file, `news/posts.json`, and their videos, captions and pictures sit under `news/file/`, all in the `the-midnight-saloon-build-files` bucket (`worker/news/`). A scheduled post shows once its time has passed, checked as the page is read, so there is no timer. Replacing or removing a post's file deletes the old one; one that was sent and never saved in a post stays in the bucket. Previews have no bucket, so no news.

The Events page (`/events`) lists conventions and other events people run outside the app. Anyone signed in suggests one, and it waits at the top of the page for an admin, who presses Add, Edit or Decline. What an admin adds shows at once. The events are one file, `events/events.json`, and their logos and pictures sit under `events/picture/`, in the same bucket (`worker/events/`). An event leaves the list once it is over, and the nightly job deletes it with its pictures, as it does a suggestion that waited 90 days.

## Licence

The Midnight Saloon is free software under the [GNU Affero General Public License, version 3 only](LICENSE). If you run a changed version for other people, you must offer them its source (section 13).

[NOTICE.md](NOTICE.md) lists what the licence doesn't cover: our name and logo, modes and rules other people invented, what people make with the app, and other people's work kept under its own licence. A new bundled asset or model gets a row there, a line on the Credits page and its licence text in `static/licences/`. [CONTRIBUTING.md](CONTRIBUTING.md) has the terms for contributions.

## Data and acknowledgements

Character pictures come from [Noto Emoji](https://github.com/googlefonts/noto-emoji) (Apache 2.0). The rules terms are the game's own `rulebook`, in our own words.

The Midnight Saloon is not affiliated with The Pandemonium Institute. Blood on the Clocktower is a trademark of Steven Medway and The Pandemonium Institute; none of its characters, scripts or art comes with the app.
