import { expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import lastOrders from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import { canonical } from './canonical.ts';
import { loadScript, scriptToJson } from './script.ts';

// A custom character is written out and read back each time its script is saved. A rule the
// reader refuses then is gone from the game, and nothing on the screen says so.

const data = testGameData();
/** Last Orders' characters as custom ones: between them they use almost every rule there is. */
const custom = lastOrders.characters.map((character) => ({
	...character,
	id: `my${character.id}`
}));

/** Each character whose rules are not the same once its script was saved. */
function changedBySaving(meta: object, characters: readonly { id: string }[]): string[] {
	const read = (json: readonly unknown[]) => loadScript(json, data).script!;
	return characters.flatMap((entry) => {
		const before = read([{ id: '_meta', name: 'Saved', ...meta }, entry]);
		const after = read(JSON.parse(JSON.stringify(scriptToJson(before))) as unknown[]);
		// As text, where a setting that is there but undefined counts as left out.
		const text = (script: typeof before) =>
			canonical(JSON.parse(JSON.stringify(script.characters[0]!.rules ?? {})));
		return text(before) === text(after) ? [] : [entry.id];
	});
}

it('a saved script keeps every rule of its custom characters', () => {
	expect(custom.length).toBeGreaterThan(150);
	expect(changedBySaving({}, custom)).toEqual([]);
});

it('a saved script keeps every rule of a Workshop game’s characters', () => {
	const { id, name, version, game, characters } = lastOrders;
	expect(changedBySaving({ game: { ...game, id, name, version } }, characters)).toEqual([]);
});
