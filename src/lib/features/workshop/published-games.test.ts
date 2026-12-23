/**
 * The table games we publish on the Workshop as Wildheart, as files (Trevor, 2026-12-23: "All
 * games are workshop items"). Each reads as a shared file, goes up with every one of its own
 * tests passing, and plays by the same rules as the app's own copy until that one is taken out.
 * Games on a board are checked in `core/testing/games/games.test.ts`.
 */
import { describe, expect, it, vi } from 'vitest';
import { isTableFile } from '#lib/core/modes/index.ts';
import { checkSharedFile } from '#lib/core/modes/shared-file.ts';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { testsToPublish } from './publish-tests.ts';

vi.mock('#lib/features/characters/game-data.svelte.ts', () => ({ loadOfficialData: vi.fn() }));

const files = import.meta.glob<{ id: string; game: object }>(
	'/src/lib/core/testing/games/*.game.json',
	{ eager: true, import: 'default' }
);
const tests = import.meta.glob('/src/lib/core/testing/games/*.tests.json', {
	eager: true,
	import: 'default'
});
const bundled = import.meta.glob<Record<string, unknown>>('/src/lib/core/data/ruleset/*.json', {
	eager: true,
	import: 'default'
});

const tableGames = Object.entries(files).filter(([, file]) => isTableFile(file));

describe.each(tableGames)('%s', (path, file) => {
	it('reads as a file someone shares', () => {
		const read = checkSharedFile('game', file, committedGameData());
		expect(read).toMatchObject({ ok: true });
	});

	it('goes up with every one of its tests passing', async () => {
		const sent = await testsToPublish(file, tests[path.replace('.game.', '.tests.')]);
		expect(sent).toMatchObject({ state: 'sent' });
		if (sent.state !== 'sent') return;
		expect(sent.total).toBeGreaterThan(0);
		expect(sent.passing).toBe(sent.total);
	});
});

const ownCopy = (file: { id: string }) =>
	bundled[`/src/lib/core/data/ruleset/${file.id.replace('wildheart-', '')}.json`];

// A game we gave our own name has no copy under it in the app.
describe.each(tableGames.filter(([, file]) => ownCopy(file)))('%s', (_, file) => {
	it('plays by the same rules as the app’s own copy, while there is one', () => {
		expect(ownCopy(file)).toMatchObject(file.game);
	});
});
