# Renaming the app

Trevor, 2026-12-17: "our name will be changing in the near future, make sure the framework is ready so that swapping is easy". Everything people see reads the name, tagline, addresses, repository and icons from one file, `src/lib/core/brand.ts`. This checklist is the rest: what that file can't reach.

## 1. In the repository (one PR into main)

- [ ] Change `BRAND` in `src/lib/core/brand.ts`: `name`, `shortName`, `tagline`, `description`, `domain`, `signInEmail`, `supportEmail`, `fileSlug`, `githubRepo` (if the repository is renamed too, step 3).
- [ ] Run `npm run brand:sync`. It copies the brand into the files that can't import it (listed in `scripts/lib/brand-files.ts`): the web app manifest, the start-up failure screen (`static/boot-failure.js`), the Apple touch icon link and the link preview in `src/app.html`, the sign-in sender in `wrangler.jsonc`, the Room bots workflow's site choice and the Question issue form. `scripts/brand-files.test.ts` fails until they match.
- [ ] The logo in the app is drawn letters (`src/lib/core/logo/logo-art.ts`), so it can't say a new name by itself: until it is drawn again, the app writes the new name out as text. When it is, set `BRAND.logoSays` to the name it says. Then `npm run moons:sync`, which draws it on the loading screen in `src/app.html` (with another name, that shows the two moons alone), and `npm run brand:pictures`, which draws it at the top of the emails.
- [ ] The app icon is the logo's two moons, drawn by `scripts/lib/brand-pictures.ts`. For a new one, change `appIcon` there, give the files new names in `BRAND.icons` (installed apps and chat apps keep the picture they have for an address they know), then run `npm run brand:sync` and `npm run brand:pictures` and delete the old files.
- [ ] The privacy page names the sign-in sender from `BRAND`, so its text changes: change `PRIVACY_VERSION` in `src/lib/core/protocol/account/account-protocol.ts` and set `POLICY_CHANGED.privacy` in `policy-dates.ts` beside it to now.
- [ ] By hand, for developers only: the titles of `README.md` and `CLAUDE.md`, the "not affiliated" line at the end of the README, its Licence part, and the names and address in `NOTICE.md`.
- [ ] `npm run verify`. `scripts/brand-files.test.ts` also fails if code spells the name or domain out instead of reading `BRAND` (comments and test examples may).

## 2. Cloudflare (dashboard, Trevor)

- [ ] Register the new domain and add it to the Cloudflare account.
- [ ] Attach it to the `the-midnight-saloon` Worker as a Custom Domain. `wrangler.jsonc` lists no routes on purpose (its comment says why), so this is dashboard only.
- [ ] Attach `status.` and the new domain to the `the-midnight-saloon-status` Worker as a Custom Domain too, for the status page.
- [ ] Onboard the new domain under Email Sending (Cloudflare Email Service) before the release, or sign-in emails from `signInEmail` fail.
- [ ] Turn on Email Routing for the new domain and forward `supportEmail` to an inbox someone reads, then send it a test: the privacy page and the Terms give it as the contact.
- [ ] On Discord's developer site, change the bot's name and picture and add the redirect and the Interactions Endpoint URL for the new domain (README, Discord bot), or nobody can add the bot or use its command.
- [ ] Decide what the old domain does (below). To redirect it: add the old host to `BRAND.formerDomains` and add a Redirect Rule on its zone (301 to the new domain, path and query kept) for every path except `/service-worker.js`. The Worker answers that one with a service worker that retires the copy of the app each device kept (`worker/former-domain.ts`); without it, devices that opened the old address keep running their cached copy and never see the redirect. Keep the old domain registered so old links and printed QR codes still land somewhere.

### What a new domain does to people's devices

Browsers keep everything by site, so on the new domain the app starts empty for each person:

- Games, notes, Library scripts, settings and anything else kept only on the device stay on the old domain. Signed-in people get their synced data back (Library, settings, profile) after signing in once more. This matches the no-migrations rule (Trevor, 2026-11-10), but it is the one visible cost of a rename.
- The installed app (Home Screen) keeps opening the old domain. People install again from the new one.
- Back to town notifications are tied to the old domain; people turn them on again.
- Live rooms, accounts, shared scripts and reports live on the server and work on both domains.

Keeping the old domain serving the app for a while (no redirect at first) lets people finish games in progress and export what they need before it redirects.

## 3. GitHub (optional)

- [ ] Rename the repository under Settings, General. GitHub redirects the old address, but set `BRAND.githubRepo` and sync so links, the changelog and reports use the new one.
- [ ] Check that Cloudflare Workers Builds still builds from the renamed repository; reconnect it under the Worker's Settings, Builds if not.

## 4. Cloudflare's names (optional)

Nobody sees them. A Worker keeps its storage, secrets, domains and bindings through a rename, because they follow its id, not its name (rehearsed 2027-01-02).

- [ ] Pause the Workers Builds first. A build whose `wrangler.*.jsonc` names a Worker that isn't there makes a new, empty one: with the data Worker, every account would look gone.
- [ ] Rename each Worker by its id (`PATCH /accounts/{account}/workers/workers/{id}`), not by deploying under a new name.
- [ ] Merge the new names (`wrangler.*.jsonc`, `worker/load-parts.ts`, `scripts/delete-old-previews.ts`) and build that commit before anything else.
- [ ] An R2 bucket can't be renamed. Copy it to a new one with its metadata and lifecycle rules, point the binding at it, then copy again what changed meanwhile.

## Names that stay, on purpose

Nobody sees these, and changing them costs data or deploys for nothing:

| Name                                                               | Where                                                          | Why it stays                                                                        |
| ------------------------------------------------------------------ | -------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `Room`, `SharedScript`, `AccountUser`, `AccountEmail`, `ReportBox` | Durable Object classes                                         | Renaming needs a migration and loses their storage.                                 |
| `grim-games:*`                                                     | localStorage keys, IndexedDB and cache names                   | Changing them wipes every device's games and settings (allowed, but nothing gains). |
| `grimbinder-account`                                               | Account export format id (`import-file.ts`)                    | Older exports stop importing.                                                       |
| `grimbinder`                                                       | The `abilityLook` setting's value, `grimbinder:lab-*` messages | Internal ids; the screen shows words from the i18n catalogue.                       |
| `grim-games-voice-voicemaker`                                      | The voice Worker's container (`wrangler.voice.jsonc`)          | A new name makes a second container.                                                |
| `grim-games-helper`                                                | The AI Gateway (`worker/helper/adapters/ai-gateway.ts`)        | Its limits and logs are kept under it.                                              |
| `grim-games`                                                       | `package.json` name, Vite plugin names, the `grim/` lint rules | Developer-only.                                                                     |
