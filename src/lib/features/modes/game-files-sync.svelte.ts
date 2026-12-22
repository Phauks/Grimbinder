/**
 * Games, game modes and special rules made or added on any device follow the signed-in
 * account (Trevor, 2026-12-18: "account sync should sync everything"), as one kind with one
 * switch in Settings > Data. Each file is one document, read back with the same readers that
 * check a file pasted or downloaded (kept-files.ts), so a file from a newer build waits until
 * this build can read it. Its own tests (M100) go with it, in the same document.
 *
 * Both devices changing one file: the later save wins, since a file is replaced whole when it
 * is saved again, and a copy under another id would no longer be the file games refer to.
 */
import { syncedList } from '#lib/features/account/sync/synced-list.svelte.ts';
import { customGames } from './custom-games.svelte.ts';
import { customModes } from './custom-modes.svelte.ts';
import { customRules } from './custom-rules.svelte.ts';
import { docId, fromBody, items, toBody, type Item, type Lists } from './game-file-docs.ts';
import { itemTests } from './item-tests.svelte.ts';

const lists = (): Lists => ({
	games: customGames.list,
	modes: customModes.list,
	rules: customRules.list,
	tests: itemTests.all
});

const sync = syncedList<Item>({
	kind: 'game-file',
	linkedKey: 'grim-games:game-files-linked',
	setAsideKey: 'grim-games:game-files-before-sync',
	docId,
	toBody,
	fromBody: (body) => fromBody(body, itemTests.all),
	conflict: { merge: (_base, mine) => mine },
	current: () => items(lists()),
	show(next) {
		const of = <T extends Item['type']>(type: T) =>
			next.flatMap((item) => (item.type === type ? [item.file] : [])) as Extract<
				Item,
				{ type: T }
			>['file'][];
		customGames.show(of('game'));
		customModes.show(of('mode'));
		customRules.show(of('rule'));
		itemTests.show(
			Object.fromEntries(
				next.flatMap((item) => (item.tests === undefined ? [] : [[item.file.id, item.tests]]))
			)
		);
	}
});

customGames.onChange((before, games) =>
	sync.changed(items({ ...lists(), games: before }), items({ ...lists(), games }))
);
customModes.onChange((before, modes) =>
	sync.changed(items({ ...lists(), modes: before }), items({ ...lists(), modes }))
);
customRules.onChange((before, rules) =>
	sync.changed(items({ ...lists(), rules: before }), items({ ...lists(), rules }))
);
itemTests.onChange((before, tests) =>
	sync.changed(items({ ...lists(), tests: before }), items({ ...lists(), tests }))
);
