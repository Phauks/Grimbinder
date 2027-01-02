# Copies of the server's data

The shared data Worker (`the-midnight-saloon-data`) copies its data to the R2 bucket `the-midnight-saloon-copies` every night at 09:00 UTC and keeps each copy 30 days. An admin can take one at any time, and one is taken before every restore. The Server page says above the copies whether the last one worked, and its menu row shows a count when a night went by without one or some accounts could not be read. The code is in `worker/copies/`; the routes are in `src/lib/core/protocol/account/admin-copies-protocol.ts` and answer admins only.

## What a copy holds

| Part         | In the copy                                                                    | Never in it                                               |
| ------------ | ------------------------------------------------------------------------------ | --------------------------------------------------------- |
| Accounts     | email, username, icon, accepted privacy version, every synced document         | password, sign-in sessions, API keys, pictures and sounds |
| Workshop     | items, versions, favourites, reviews, issues, collaborators, beta codes, teams | the files: they stay in their bucket (see below)          |
| Reports      | every report, with a reported draft                                            |                                                           |
| Game history | games, rooms and ratings, which name nobody                                    |                                                           |

Workshop files are not copied. A file no item uses any more, because the item was taken down or has newer versions, is kept 30 days before it is deleted, so every copy still finds its files.

An account's pictures and sounds are not copied either. A copy is gzipped JSON, and an account's documents fill as many files as they need.

Friends, groups, messages, rulings, the forum, scheduled games, who follows which Workshop creator, drafts edited together and script share codes are left out. A reported draft is kept with its report. Putting back a friend list could undo a block or an unfriending, and putting back messages or posts could bring back deleted ones. For these, and for a moment between two copies, Cloudflare keeps 30 days of each Durable Object's history ([point in time recovery](https://developers.cloudflare.com/durable-objects/api/sqlite-storage-api/#pitr-point-in-time-recovery-api)); nothing in the app uses it.

## What a restore does

It only adds. It deletes nothing, so anything made since the copy stays.

- **A deleted account** comes back with its documents, email and username. Nobody is signed in to it; its owner signs in with an emailed code. It stays away when another account uses its email now, and comes back without its username when someone else has that. Put one back only when its owner asks: people who deleted their account meant to.
- **An account an admin deleted less than 7 days ago** isn't put back, nor are its Workshop items: it is still kept whole, and Accounts can bring it back with everything a copy leaves out.
- **An account that is still here** gets back the documents it no longer has. With `replace`, for a release that broke documents, every document that was in the copy goes back to how it was.
- **A Workshop item** comes back when its author has an account, with the versions, favourites, reviews, issues and collaborators it had. A team account invites its members again. One an admin took down for a reason should stay down.
- **Reports and games** come back where they are gone.

To undo a restore, use the copy taken just before it: with `replace` for documents, or by deleting again what came back.

## Checking it

`npx vitest --run --project worker worker/copies` makes accounts, items, reports and games in a local copy of the server, deletes them and puts them back. Never try a restore out on the live site.
