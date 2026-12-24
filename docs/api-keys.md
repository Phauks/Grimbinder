# API keys

Apps, scripts and AI agents use an account through an API key, made on Account › API keys
(`src/lib/features/account/ApiKeysPage.svelte`). This page lists what a key can call. What each
permission covers is `KeyScope` in `src/lib/features/account/account-keys.ts`.

## Sending a key

- Header `Authorization: Bearer key.<account id>.<key id>.<secret>`. A key request needs no
  `Origin` and no cookie; with a key, a cookie is ignored.
- The account id and key id are not secret (the API keys page shows `key…<key id>`); the secret
  is shown once, when the key is made, and only its hash is stored.
- A key that is unknown, revoked, ended, not started yet, or used from an address it is not
  limited to gets `401`. A valid key asking for something it may not do gets `401` or `403`.
- Write includes read. A key never manages the account: email, password, username, devices,
  keys, export, deletion, reports, admin, team publishing and messages stay with a signed-in
  person.

## Calls

| Call                                                                                                                                                                    | Needs                                                   |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- |
| `GET /api/account/key`: the key's account (`id`, `username`) and its own settings (name, permissions, Workshop items, addresses, start and end)                         | any valid key                                           |
| `GET /api/account/docs/<kind>`, `PUT /api/account/docs/<kind>/<id>`: Library documents (`script`, `game-file`, `collection`, `library-labels`, `library-item`, `media`) | `library.<part>:read` or `:write` (`LIBRARY_PARTS`)     |
| `GET /api/workshop/mine`: your items, hidden ones too                                                                                                                   | `workshop.items:read`                                   |
| `POST /api/workshop/publish`: a new item (no `id`, no `as`)                                                                                                             | `workshop.items:write`, on a key that reaches all items |
| `POST /api/workshop/publish`: a new version (`id`)                                                                                                                      | `workshop.versions:write`, on that item                 |
| `POST /api/workshop/items/<id>/release`: release a beta                                                                                                                 | `workshop.versions:write`, on that item                 |
| `POST /api/workshop/items/<id>/share`, `/ai`: sharing and the AI statement                                                                                              | `workshop.pages:write`, on that item                    |

A publish body is what the app's Publish dialog sends (`WorkshopPublishRequest` in
`src/lib/core/workshop/workshop.ts`), with `checksum` from `workshopChecksum(file, tests)`. The
server runs the same file checks as the app. `pictures` is the item's logo and up to eight pictures
(`ItemPictures` in `src/lib/core/workshop/workshop-pictures.ts`), each a `data:` URL, or the hash of
one the item already has; a new version without it keeps the item's own. `update` says who needs a
new version, which its number then shows (`workshop-version.ts`): `everyone`, also when it is left
out (2.4 to 3.0), `storyteller` (to 2.5) or `fix` (to 2.4.1). The answer's `version` is one whole
number, 2.4.1 as `2004001`.

To publish as a team, make the key on the team's own account; a key can't publish `as` a team.
