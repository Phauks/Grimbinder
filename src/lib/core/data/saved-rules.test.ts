import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import lastOrders from '#lib/core/testing/games/last-orders.game.json' with { type: 'json' };
import { canonical } from './canonical.ts';
import { loadScript, scriptToJson } from './script.ts';

// A custom character is written out and read back each time its script is saved. A rule the
// reader refuses then is gone from the game, and nothing on the screen says so.

const data = committedGameData();
const folder = new URL('./rules/', import.meta.url);
/** The official characters as custom ones: between them they use almost every rule there is. */
const official = readdirSync(folder).flatMap((file) => {
	const character = data.byId.get(file.replace('.json', ''));
	if (!character) return [];
	const { type, name, ability, reminders, remindersGlobal } = character;
	const rules: unknown = JSON.parse(readFileSync(new URL(file, folder), 'utf8'));
	const id = `my${character.id}`;
	return [{ id, name, ability, reminders, remindersGlobal, team: type, rules }];
});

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
	expect(official.length).toBeGreaterThan(150);
	expect(changedBySaving({}, official)).toEqual([]);
});

it('a saved script keeps every rule of a Workshop game’s characters', () => {
	const { id, name, version, game, characters } = lastOrders;
	expect(changedBySaving({ game: { ...game, id, name, version } }, characters)).toEqual([]);
});
