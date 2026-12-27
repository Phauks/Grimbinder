import { afterEach, describe, expect, it } from 'vitest';
import lastOrders from '#lib/core/data/games/last-orders.game.json' with { type: 'json' };
import { gameFileRuleset, type GameFile } from '#lib/core/modes/index.ts';
import { classicScript, WEREWOLF_FILE } from '#lib/core/testing/games/index.ts';
import { gameDataOf } from '#lib/core/modes/game-file-data.ts';
import { NO_GAME_DATA as nothing } from './game-data.ts';
import { setLibraryGames, type LibraryGame } from './ruleset/moved-games.ts';
import { loadScript, scriptToJson } from './script.ts';

const asGame = (file: GameFile): LibraryGame => ({
	ruleset: gameFileRuleset(file),
	characters: file.characters ?? [],
	scripts: []
});
const orders = asGame(lastOrders as unknown as GameFile);
const werewolf = asGame(WEREWOLF_FILE);
const have = (...games: LibraryGame[]) => setLibraryGames(() => games);
afterEach(() => have());

const first = lastOrders.scripts[0].characters;
const names = (script: unknown) => loadScript(script, nothing).script?.characters.map((c) => c.id);

describe('a script that only names its characters', () => {
	it('plays the game here that has them, whole', () => {
		have(werewolf, orders);
		const { script, problems, unknown } = loadScript(
			[{ id: '_meta', name: 'Ours' }, ...first],
			nothing
		);
		expect(problems).toEqual([]);
		expect(unknown).toBeUndefined();
		expect(script?.name).toBe('Ours');
		expect(script?.meta.ruleset).toBe(orders.ruleset.id);
		expect(script?.characters.map((c) => c.id)).toEqual(first);
		// The game's own, with its rules, as when the game's own script is loaded.
		expect(script?.characters.every((c) => c.game === orders.ruleset.id)).toBe(true);
	});

	it("keeps the app's own characters as ids, so a script stays short and reads the same again", () => {
		have({ ...orders, comesWithApp: true }, werewolf);
		const data = gameDataOf(lastOrders as unknown as GameFile);
		for (const meta of [{}, { ruleset: orders.ruleset.id }]) {
			const json = [{ id: '_meta', name: 'Ours', ...meta }, ...first];
			const { script, problems } = loadScript(json, data);
			expect(problems).toEqual([]);
			expect(scriptToJson(script!)).toEqual(json);
		}
	});

	it('needs no script details, and may be a list inside an object', () => {
		have(orders);
		expect(names(first)).toEqual(first);
		expect(names({ name: 'Ours', characters: first })).toEqual(first);
		expect(loadScript({ name: 'Ours', characters: first }, nothing).script?.name).toBe('Ours');
	});

	it('plays the game it names, not the one that knows more of it', () => {
		have(orders, werewolf);
		const id = String(WEREWOLF_FILE.characters![0].id);
		const { script } = loadScript([{ id: '_meta', ruleset: werewolf.ruleset.id }, id], nothing);
		expect(script?.meta.ruleset).toBe(werewolf.ruleset.id);
		expect(script?.characters).toHaveLength(1);
	});

	it('keeps its own characters and the jinxes it adds', () => {
		have(orders);
		const own = { id: 'lamplighter', name: 'Lamplighter', team: 'townsfolk', ability: 'Light.' };
		const [a, b] = first;
		const { script } = loadScript(
			[{ id: a, jinxes: [{ id: b, reason: 'They argue.' }] }, b, own],
			nothing
		);
		expect(script?.characters.map((c) => c.id)).toEqual([a, b, 'lamplighter']);
		expect(script?.characters[2].game).toBeUndefined();
		expect(script?.homebrewJinxes.map((j) => j.reason)).toContain('They argue.');
	});

	it('says which characters no game here has', () => {
		have(orders);
		const none = loadScript(['stranger1', 'stranger2'], nothing);
		expect(none.script).toBeUndefined();
		expect(none.unknown).toEqual(['stranger1', 'stranger2']);
		expect(none.problems.map((p) => p.message)).toEqual([
			'No game on this device has these characters: stranger1, stranger2.'
		]);
		const some = loadScript([...first, 'stranger1'], nothing);
		expect(some.unknown).toBeUndefined();
		expect(some.problems.map((p) => p.message)).toEqual([
			'“stranger1” isn’t in any game on this device. Skipped.'
		]);
		expect(some.script?.characters).toHaveLength(first.length);
	});

	it('a script written out whole is left as it is', () => {
		have(orders, werewolf);
		const script = classicScript(WEREWOLF_FILE);
		expect(names(script)).toHaveLength(script.length - 1);
	});
});
