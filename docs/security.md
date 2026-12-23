# Security rules

What the server does to keep accounts safe, for whoever changes it. The numbers are constants in `src/lib/features/account/account-protocol.ts`; change them there, then here. The page people read is Security and rules (`src/routes/security`). A weakness never goes in this file or in a pull request, because the repository is public: report it with the button on that page.

## Signing in

- **By code or link.** Signing in emails a 6-digit code and a link, good for 10 minutes and once. An address gets at most 5 codes an hour.
- **Wrong codes.** 5 wrong ones end a code. After 10 in a day no code works for that address until the day is over; the emailed link still does, so nobody is locked out by someone else's guesses.
- **By password**, for whoever sets one. It has 10 to 200 characters, any characters, with no rule about which. One that leaked from another site is refused, and so is one made of little more than the app's name, the email address or the username (`worker/account/password-check.ts`). After 10 wrong ones in an hour only a code or link works.
- **Per device limits.** Asking for codes and trying passwords are also limited by network address (`ratelimits` in `wrangler.jsonc`).
- Sign-in says whether an address has an account, so that it can show the right next step. Those lookups share the limit on asking for codes.

## Sessions

- A session is a random token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie that only `/api` receives. The server keeps its SHA-256 hash.
- It ends after 180 days unused, or after 12 hours without "Remember me". Signing in on a browser ends the session it had.
- Account lists every session and can end each one. Changing the password ends the others.

## Confirm it's you

Changing the email or password, making or changing an API key and deleting the account need proof from the last 10 minutes: signing in, the password, or a new emailed code. A new route that lets someone keep, move or end an account belongs in `needsConfirm` (`worker/account/confirm-routes.ts`).

## Admins

- An admin is an account whose email is in `ADMIN_EMAILS`, a setting on Cloudflare. `isAdmin` (`worker/admins.ts`) is the one check, and every admin route calls it. It answers yes only for a session that has passed the second step.
- **Second step.** A code from an authenticator app (RFC 6238: 6 digits, a new one every 30 seconds, each good once), entered once for each sign-in. Setting it up is itself a change that needs "Confirm it's you". After 10 wrong codes in a day the app's codes stop working until the day is over.
- **Backup codes.** Setting it up shows 10, each good once, for when the app is lost. They still work on a day when the app's codes have stopped.
- With both the app and the codes lost, put another account's address in `ADMIN_EMAILS`.
- Once it is set up, the changes under "Confirm it's you" also need it passed in that session.

## What is kept, and how

| What                     | How                                                  |
| ------------------------ | ---------------------------------------------------- |
| Passwords                | PBKDF2 with SHA-256, 100,000 rounds, a salt of each  |
| Session and API key text | SHA-256 of a random token                            |
| Second step backup codes | SHA-256 of 80 random bits                            |
| Second step app key      | as it is, because the server works out codes from it |
| Emailed codes            | SHA-256, deleted when used or after 10 minutes       |

100,000 rounds is the most Cloudflare Workers allow.

## The log

`worker/security-log.ts` writes these beside Cloudflare's request lines, which are deleted after 7 days: signing in and out, a refused sign-in, confirming it's you and failing to, the second step set up, passed or refused, a changed email or password, an API key made, changed or revoked, sessions ended, an account deleted, and every `/api` answer of 401, 403 or 429. A line names an account by its ID. It never holds an email address, a code, a password or a key.

## Services outside Cloudflare

| Service           | Sent                                                  | If it doesn't answer     |
| ----------------- | ----------------------------------------------------- | ------------------------ |
| Have I Been Pwned | 5 of the 40 characters of a new password's SHA-1 hash | the password is accepted |
