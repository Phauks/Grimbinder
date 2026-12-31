# Shared components

Trevor's rule: the same feature in two places is one shared component. Before building a
control, layout or helper, look here first. If what you need is close but not quite, extend
the shared one (a prop, a snippet) instead of copying it.

## Finding a piece

The pieces are listed by area, one file each. Search them all for what the thing does, in two
or three words of your own (`grep -i "drop-down" docs/shared/*.md`), then for the folder you
are working in. Read a whole file only when you are changing that area.

- [Controls](shared/controls.md): buttons, menus, dialogs, fields, pickers, tabs, tables, charts, icons, colours.
- [Page layout](shared/layout.md): pages, panes, rows, columns, scrolling, sticky bars, sizes that fit, motion.
- [Characters and scripts](shared/characters.md): a character or token drawn anywhere, script pages and pickers, the Character builder, achievements.
- [The board and a game under way](shared/board.md): seats, reminders, night steps, day, votes, notes, bluffs, setup, the player screen.
- [Playing online, and people](shared/online.md): rooms, calls, chat, friends, groups, forum, notifications, sharing.
- [Games and the Workshop](shared/games.md): game designer, modes, special rules, Library, Workshop, games on their own screens.
- [The app itself](shared/app.md): settings, account, reports, sound, storage, requests, words, Features page, test helpers.
- [Character rules as data](shared/rules.md): what each part of a rules block does, optional rules, modes and special rules as rule sources.

## Adding a piece

One list line in its area's file, in alphabetical order, never in this one: what it is for, its
file, and what enforces it. When a change moves or removes a piece, its line changes in the same
PR. A line is never a table row: Prettier pads every row of a table to the longest cell, so two
PRs that each added a row used to conflict over the whole table.

Merging `main` in keeps both sides of these files (`merge=union` in `.gitattributes`), so a line
both sides changed is there twice afterwards. `scripts/shared-components.test.ts` fails on that,
and on a line naming a component that is gone: keep the newer one.

## Where things live

- `src/lib/core`: Pure TypeScript rules and data, with Vitest tests. No Svelte or DOM.
- `src/lib/ui/primitives`: Controls with no game knowledge. Features never import `@ark-ui/*`.
- `src/lib/ui/layout`: Page structure: `Page`, `PageSection`.
- `src/lib/ui/builder`: The parts every builder page shares (Script builder, Character builder, Game designer).
- `src/lib/ui/share`: The share screen (code, QR, link).
- `src/lib/ui/*.ts`: Helpers with no game knowledge: `stored.ts`, `download.ts`, `clipboard.ts`.
- `src/lib/features/characters`: Anything that draws a character or reminder.

## Lists that only shrink

Some lints start with a list of files written before the lint (for example
`LOCAL_STORAGE_TODO` in `eslint.config.js`). Move a file onto the shared piece and take it off
the list. Never add a file to one.

`TRAIT_TODO` in `src/lib/core/rules/trait-coverage.test.ts` lists official characters whose
ability text names a mechanic (poison or drunk, can't die, registers, kills, dies) that no rule
encodes, each with why. Give a new character the rule rather than an entry; take an entry off
once its rule exists.

`npm run lint:knip:prod` (`scripts/check-knip-prod.ts`) runs knip on the app alone (the `!`
entries in `knip.jsonc`), so a file or export only tests use fails. Its `TESTS_ONLY_TODO` lists
what reached only tests when it started: use each in the app or delete it, then take it off.

`npm run lint:lines` (`scripts/check-lines.ts`) keeps every source file at 800 lines or fewer
(tests, `*.data.ts` rules tables, i18n catalogs and generated files aside). Its `LARGE_FILES`
names the files kept longer on purpose (Trevor, 2026-10-29: the grimoire board and
DataTable), each with why and a cap. A change that would take one past its cap splits a piece
out instead of raising the cap; a file split under 800 comes off the list (a stale entry is
reported, not a failure, so parallel splits never break each other).

`npm run lint:knip` (`knip.jsonc`) fails on a file, an exported value or a dependency nothing
uses. Delete it, or drop the `export` when only its own file uses it; an export kept on
purpose for later says why with `@public` in its doc comment.

## Still to share

The open items, with owners, are in the project's component review
(`component-review/consolidation-plan.md` in the shared project files).
