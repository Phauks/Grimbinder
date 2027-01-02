# Security rules

What the server does to keep accounts safe, for whoever changes it. The numbers are constants in `src/lib/core/protocol/account/account-protocol.ts`; change them there, then here. The page people read is Security and rules (`src/routes/security`). A weakness never goes in this file or in a pull request, because the repository is public: report it with the button on that page.

## Signing in

- **By code or link.** Signing in emails a 6-digit code and a link, good for 10 minutes and once. A new address gets a code alone. An address gets at most 5 codes an hour.
- **Wrong codes.** 5 wrong ones end a code. After 10 in a day no code works for that address until the day is over; the emailed link still does, so nobody is locked out by someone else's guesses.
- **By password**, which a new account must pick (accounts from before Dec 2026 may have none). It is checked before the code is sent but never kept with it: the code's own request brings it, so asking for a code to somebody else's address never sets their password. A code never changes the password of an account that is already there. It has 10 to 200 characters, any characters, with no rule about which. One that leaked from another site is refused, and so is one made of little more than the app's name, the email address or the username (`worker/account/password-check.ts`). After 10 wrong ones in an hour only a code or link works.
- **Per device limits.** Asking for codes and trying passwords are also limited by network address (`ratelimits` in `wrangler.jsonc`).
- Sign-in says whether an address has an account, so that it can show the right next step. Those lookups share the limit on asking for codes.

## Sessions

- A session is a random token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie that only `/api` receives. The server keeps its SHA-256 hash.
- It ends a year after signing in however much it is used, after 180 days unused, or after 12 hours without "Remember me". Signing in again to the same account on a browser ends the session it had.
- Up to five accounts can be signed in on a browser (Trevor, 2026-12-23). The one in use is in the cookie above. Each other one waits in a cookie of its own, `__Secure-session-<account ID>`, which only `/api/auth` receives, so no other route can act for it. Switching swaps the two and never counts as signing in or confirming it's you: each session keeps its own year, its days unused, its "Remember me" and its second step (`worker/account/cookies.ts`, `device-accounts.ts`).
- A page sends the account it shows (`X-Account`, or `?as=` on a socket). A request for another account than the one in use counts as signed out, so a tab left open never writes to the wrong account.
- Each account's stored things have a place of their own on the device (`src/lib/ui/storage-slot.ts`). Someone who can use the browser can still switch to any account signed in there.
- Notifications go to a device only while the account's session on it lasts (`worker/friends/push-devices.ts`).
- Account lists every session and can end each one. Changing the password ends the others.

## Confirm it's you

Changing the email or password, making or changing an API key and deleting the account need proof from the last 10 minutes: signing in, the password, or a new emailed code. A new route that lets someone keep, move or end an account belongs in `needsConfirm` (`worker/account/confirm-routes.ts`).

## Admins

- **Owners and admins.** An owner is an account whose email is in `OWNER_EMAILS`, a setting on Cloudflare's `the-midnight-saloon-data`. Owners do all an admin does, and alone choose the admins, on the Team page (`worker/team.ts`). The list keeps each admin's and moderator's account ID, who gave the role and when (`worker/account/objects/team.ts`), and a row goes when the role ends or the account is deleted. It is read on every request, so ending a role works at once, and closes any live game that admin was watching (`endWatching`).
- Nobody can make or remove an owner in the app, and an owner's email changes there only once `OWNER_EMAILS` has the new one. If the list can't be read, owners still get in and nobody else does.
- **`ADMIN_EMAILS`** is the older setting. While `OWNER_EMAILS` is empty, the addresses in it are the admins. Once an owner is named, each of its accounts goes on the list once and the setting counts no more for it. Open Team, check that everyone is there, then delete the setting.
- `isAdmin` (`worker/admins.ts`) is the one check, and every admin route calls it. It answers yes only for a session that has passed 2-Factor Authentication, and never for an API key, so no key can give a role.
- **First, the rules.** An admin chosen in the app sees nothing of the admins' until they pass 2-Factor Authentication, say they are 18 or over and agree to the rules (`mustAgree`, `worker/admins.ts`), and again when the rules change (`MODERATOR_RULES_AT`). Moderators do the same.
- **Moderators.** An admin or an owner makes them, on the Team page. A moderator reads and answers the reports about what people wrote or showed, and nothing else (`worker/moderator.ts`).
- The server decides which reports a moderator gets and leaves the rest out (`worker/moderator-view.ts`). Reports about children, intimate pictures, calls, streams, held pictures, security or anyone on the team are the admins' alone. So is every other report about the same thing as one of those, and one that names nothing in the app. Moderators get no account ID, email or sender, and nothing the report was sent with. "Send to an admin" takes a report off every moderator's list.
- A moderator's act names only the report. The server works out from it which account, group, game or item is meant, so they reach no other. They suspend for 7 days at most and 10 accounts an hour, and can't delete an account or a group, close a room or put back what an admin still has to judge.
- **Admin keys.** An admin key is the one way past that. It can only be made or changed in such a session, and reaches only what `worker/admin-keys.ts` lists: it reads the server's numbers, the lists of games without room codes or names, and feedback without who sent it, how to reach them or what they sent with it. It can change a piece of feedback's status and nothing else. Reports of harm are out of its reach.
- An admin key ends at most 90 days after it was made or last changed, and answers 60 requests a minute. Every request checks that its account is still an admin's. Revoking it, signing out the account's other devices, a new password and a new authenticator app each end it at once.
- Every admin is emailed when an admin key is made or changed. The admin log keeps each key made, changed or revoked, and each status a key changed.
- **Admin log.** Whatever an admin changes for someone else or the whole site writes a line in the ReportBox (`addLog`), with ids, the rule and the reason, never an email or someone's words, and is kept a year. It says whether an admin did it signed in, with an API key, or the app did it by itself. Reading isn't logged, watching a live game included. `scripts/admin-log.test.ts` fails on a new admin check until it is counted there. An account's own lines are in its Download my data, so a line about a report they mustn't learn of names the report alone. What is changed in Cloudflare's dashboard is in Cloudflare's own audit log.
- Feedback holds what people wrote, so no outside AI service reads it through a key until the privacy policy names that service. Its text may also try to give orders to an AI that reads it.
- **2-Factor Authentication**, `second-step` in the code. Everyone with a role needs it. A code from an authenticator app (RFC 6238: 6 digits, a new one every 30 seconds, each good once), entered once for each sign-in. Setting it up is itself a change that needs "Confirm it's you". After 10 wrong codes in a day the app's codes stop working until the day is over.
- **Backup codes.** Setting it up shows 10, each good once, for when the app is lost. They still work on a day when the app's codes have stopped.
- With both the app and the codes lost, an owner resets an admin's or a moderator's 2-Factor Authentication on the Team page, and an admin a moderator's. It signs them out everywhere, and they set it up again. An owner who loses both asks the other owner, or puts another account's address in `OWNER_EMAILS`.
- Once it is set up, the changes under "Confirm it's you" also need it passed in that session.
- **Asked again.** Deleting someone's account or a group, restoring a backup and replacing 2-Factor Authentication need a code typed in the last 10 minutes (`askForCode`, `worker/admin-code.ts`), as an open laptop is signed in already. A new admin act that can't be taken back calls it too. Every change to the team needs a code of its own, however lately one was typed, and that code opens nothing else.
- **Seven days to undo.** An account or a group an admin deletes closes at once: signed out, no sign-in, and nothing of it shown to anyone. What it wrote in chats, the forum and the Workshop is set aside (`worker/set-aside.ts`). The nightly job erases it once 7 days are over (`worker/account/closed.ts`), and until then any admin can keep it. The end can't be put off. What it was reported for is deleted straight away and never comes back. Someone deleting their own account waits for nothing.
- **Limits.** One admin deletes at most 5 accounts and groups an hour, and 10 a day (`worker/admin-turns.ts`).
- **Emails.** Every owner and admin is emailed when one of them deletes an account or a group (its ID and the day it is erased, never its name), reaches that limit, restores a backup, replaces their 2-Factor Authentication or signs another admin out everywhere, when someone's role changes or their 2-Factor Authentication is reset, and when a moderator reaches the limit on suspensions (`worker/admin-emails.ts`).

## Who may do what

- Anyone with a room's code may join it. Only the device that opened it is its Storyteller, which it proves with a key made on that device. A player's phone gets only what its seat may know (`src/lib/core/sync/public-projection.ts`). The one exception is an imported table's own scripts: while they run, the host's device is sent every hidden card, and the table says so (`worker/room-table.ts`).
- An account's data is read and changed only with its session, or with an API key for what that key covers.
- A group's owner decides who is in it. Chats are read only by the people in them, and an admin or a moderator reads one message only when someone reported it.
- Anyone signed in can read a public report's title and description. What it was sent with, and a private report, are for the admins and whoever sent it.
- A new route says who may call it, checks that on the server, and answers "Not found" to anyone else where the thing itself is private.

## Limits

| Limit                                     | Where it is set                                       |
| ----------------------------------------- | ----------------------------------------------------- |
| Requests a minute, per address or account | `ratelimits` in `wrangler.jsonc`                      |
| Messages from one device in a room        | `worker/message-limit.ts`: 300 at once, 30 a second   |
| Size of a request                         | each route, read with `readCappedText` and its family |
| Codes and wrong passwords                 | `account-protocol.ts`, above                          |
| Accounts and groups one admin deletes     | `act-protocol.ts`: 5 an hour, 10 a day                |
| Accounts one moderator suspends           | `moderator-protocol.ts`: 10 an hour                   |
| Calls, cameras and call data              | `src/lib/core/sync/voice-limits.ts`                   |

A new route that takes a body reads it with `readCappedBytes`, `readCappedText` or `readCappedJson` (`src/lib/core/sync/request-body.ts`), never `request.json()`. One that anyone can call without an account has a limit per address.

## Files people send

Every file is read by our own code before anyone else gets it, and is never run.

| File                                    | Checked by                                                   | Most           |
| --------------------------------------- | ------------------------------------------------------------ | -------------- |
| Script, game, mode or other shared file | `checkSharedFile` or its own reader: JSON of that kind       | 256 KB to 8 MB |
| Picture for a room                      | type (`isRoomImageType`), size and hash                      | 1.5 MB         |
| Player's own picture                    | the same                                                     | 128 KB         |
| An account's own pictures and sounds    | size and hash; sent back only to that account, as a download | 8.5 MB         |

## Answers and connections

- Every answer carries the headers in `worker/answer-headers.ts`, and every file those in `static/_headers`. The page's content security policy is in `vite.config.ts`.
- A request that changes something with a session must come from our own pages (`sameOriginJson`), and so must a socket (`foreignSocket`).
- The server asks other sites only through `fetchOutside` (`worker/outside-fetch.ts`), or for a Workshop connector's address, `src/lib/core/connectors/connector-fetch.ts`. A connector that searches adds the search to its own published link as query parameters, so what someone types never changes which site is asked, and new questions are limited per caller (`CONNECTOR_ASKS`).
- The one route that fetches a picture by a link from the app is `/api/table-picture-fetch` (`worker/table-picture-fetch.ts`): a signed-in session, the exact https hosts in `src/lib/core/tabletop-simulator/fetched-pictures.ts`, no redirects, PNG and JPEG only by their first bytes, with limits on size, time and pictures a minute per account (`PICTURE_FETCHES`).
- A webhook's address (`worker/webhooks/send.ts`) is https at a public name that isn't ours (`src/lib/core/connectors/public-address.ts`), and Cloudflare [refuses a name that leads to a private address](https://developers.cloudflare.com/workers/runtime-apis/fetch/#outbound-fetch-ip-protections). It answers a check before anything is sent, no redirect is followed, and of its answers only whether they took the message is kept. A message holds an event and an id, goes only while the account may see what it is about, and is signed. Making, moving and turning one on are limited per account (`SHARE_CREATES`).

## What is kept, and how

| What                     | How                                                  |
| ------------------------ | ---------------------------------------------------- |
| Passwords                | PBKDF2 with SHA-256, 100,000 rounds, a salt of each  |
| Session and API key text | SHA-256 of a random token                            |
| 2-Factor backup codes    | SHA-256 of 80 random bits                            |
| 2-Factor app key         | as it is, because the server works out codes from it |
| Emailed codes            | SHA-256, deleted when used or after 10 minutes       |

100,000 rounds is the most Cloudflare Workers allow.

Other keys, all handled by the browser's and the Workers' own Web Crypto:

| Key                                    | Kind                    | Kept                                          |
| -------------------------------------- | ----------------------- | --------------------------------------------- |
| Notifications, ours                    | ECDSA P-256             | made by the server, in its own storage        |
| Notifications, each message            | ECDH P-256, AES-128-GCM | new for every message                         |
| A room's, on the device that opened it | 256 random bits         | on that device; the server has its SHA-256    |
| Services we use                        | theirs                  | Cloudflare's secrets, never in the repository |
| A webhook's secret                     | HMAC-SHA256             | as it is, because the server signs with it    |

Random values come from `crypto.getRandomValues`. A secret that may have been seen is replaced the same day in Cloudflare's dashboard.

## The log

`worker/security-log.ts` writes these beside Cloudflare's request lines, which are deleted after 7 days: signing in and out, a refused sign-in, confirming it's you and failing to, 2-Factor Authentication set up, passed or refused, a changed email or password, an API key made, changed or revoked, a webhook made, changed or deleted, sessions ended, an account deleted, and every `/api` answer of 401, 403 or 429. A line names an account by its ID. It never holds an email address, a code, a password or a key.

## Services outside Cloudflare

| Service           | Sent                                                  | If it doesn't answer     |
| ----------------- | ----------------------------------------------------- | ------------------------ |
| Have I Been Pwned | 5 of the 40 characters of a new password's SHA-1 hash | the password is accepted |

The Worker also asks the site of a Workshop connector for its scripts, the site of a script a Workshop collection links to, and the Homebrew Wiki for characters, with nothing about who asked. When one does not answer, the app says so. A browser's own push service (Google, Apple, Mozilla or Microsoft) carries notifications, encrypted so it can't read them.

Calls, email and speech to text run on Cloudflare.

## Packages

- `package-lock.json` pins every package, and CI installs exactly those.
- A known problem in a package that ships in the app is fixed within 7 days when it is high or critical, else within 30. In a tool that only builds or tests the app, within 90. `npm audit --omit=dev` lists the first kind and `npm audit` all of them.
- The heaviest work the server does is hashing passwords and checking shared files. Both are behind the limits above.

## Decided against

What the OWASP list (ASVS 5.0, Level 2) asks for and we do another way, and why:

- **Saved games stay on the device**, with player names, also after signing out: the app works offline and most games are never tied to an account.
- **PBKDF2 at 100,000 rounds**, not more: the limit is Cloudflare's. Leaked and easy passwords are refused, and guesses are limited.
- **Emailed codes are kept as a plain SHA-256**: they are gone after 10 minutes, and wrong tries are limited.
- **A code works in another browser** than the one that asked, so that someone can read the email on a phone and sign in on a laptop.
- **Pictures may come from any https site** (`img-src`, `connect-src`): custom characters point at their makers' own pictures.
- **Codes people type** for rooms and shares are short, and lean on the limits above.
- **Ending a session needs no fresh proof**, so someone who sees a stranger in the list can act at once.
- **Uploads are not scanned for viruses**: the app never runs an uploaded file, shared files are read as data by our own code, and pictures and sounds are only shown and played.
- `/api/health` answers anyone; it says only that the server is up.
