/**
 * A game that names its own character types (Trevor, 2026-12-18: take Clocktower's leftovers
 * out of the engine): its file, a script for it, and the bag all go by the game's ids.
 */
import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { readGame } from '#lib/core/data/ruleset/read.ts';
import { typeOrder } from '#lib/core/data/ruleset/ports.ts';
import { loadScript } from '#lib/core/data/script.ts';
import type { Character } from '#lib/core/data/types.ts';
import { analyseSelection, randomSelection } from './bag-plan.ts';
import { analyseSetup } from './setup.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { baseCounts, dealtTypes, gameDealtTypes, typeCountRange } from './distribution.ts';

const data = testGameData();

/** Villagers, Wolves and a lone Mountain Man, with a table for 5 to 7 players. */
const GAME = {
	id: 'wolf-hollow',
	name: 'Wolf Hollow',
	version: 1,
	source: 'https://example.com/wolf-hollow',
	terms: { host: 'Host', elimination: 'Banish', role: 'Role', board: 'Board' },
	types: [
		{ id: 'villager', one: 'Villager', many: 'Villagers', alignment: 'village' },
		{ id: 'mountainman', one: 'Mountain Man', many: 'Hermits', alignment: 'village' },
		{ id: 'wolf', one: 'Wolf', many: 'Wolves', alignment: 'pack' }
	],
	alignments: [
		{ id: 'village', name: 'Village', informed: false, win: [{ eliminatedTag: 'wolf' }] },
		{ id: 'pack', name: 'Pack', informed: true, win: [{ matchesOthers: true }] }
	],
	setup: {
		min: 5,
		max: 7,
		counts: {
			villager: { kind: 'rest' },
			mountainman: { kind: 'same', count: 1 },
			wolf: { kind: 'steps', start: 1, from: 7 }
		}
	}
};

const entry = (id: string, team: string) => ({
	id,
	name: id[0].toUpperCase() + id.slice(1),
	team,
	ability: 'You have no ability.'
});

function wolfHollow() {
	const read = readGame(GAME);
	if (!read.ok) throw new Error(read.issues.join('\n'));
	const loaded = loadScript(
		[
			{ id: '_meta', name: 'Wolf Hollow', game: GAME },
			entry('homesteader', 'villager'),
			entry('miller', 'villager'),
			entry('smith', 'villager'),
			entry('baker', 'villager'),
			entry('mountainman', 'mountainman'),
			entry('alpha', 'wolf'),
			entry('cub', 'Wolves')
		],
		data
	);
	if (!loaded.ok || !loaded.script)
		throw new Error(loaded.problems.map((p) => p.message).join('\n'));
	return { ruleset: read.ruleset, loaded, script: loaded.script };
}

describe('a game with its own character types', () => {
	it('reads ids of its own, and refuses one that is not lower-case', () => {
		const { ruleset } = wolfHollow();
		expect(typeOrder(ruleset).slice(0, 3)).toEqual(['villager', 'mountainman', 'wolf']);
		const bad = readGame({ ...GAME, types: [{ ...GAME.types[0], id: 'Villager' }] });
		expect(bad.ok).toBe(false);
		const lost = readGame({ ...GAME, types: [{ ...GAME.types[0], shownWith: 'elk' }] });
		expect(!lost.ok && lost.issues.join()).toContain('no type “elk”');
	});

	it('deals its own types by its table, the first filling past it', () => {
		const { ruleset } = wolfHollow();
		expect(gameDealtTypes(ruleset)).toEqual(['villager', 'mountainman', 'wolf']);
		expect(dealtTypes(ruleset)).toEqual(['villager', 'mountainman', 'wolf']);
		expect(baseCounts(7, ruleset)).toEqual({ villager: 4, mountainman: 1, wolf: 2 });
		expect(baseCounts(9, ruleset)).toEqual({ villager: 6, mountainman: 1, wolf: 2 });
	});

	it('loads a script whose characters name the game’s types, with no Demon asked for', () => {
		const { loaded, script } = wolfHollow();
		const types = script.characters.map((c) => c.type);
		expect(types).toEqual([
			'villager',
			'villager',
			'villager',
			'villager',
			'mountainman',
			'wolf',
			'wolf'
		]);
		expect(loaded.problems.map((p) => p.message).join()).not.toContain('no Demon');
	});

	it('refuses a type the game doesn’t have', () => {
		const loaded = loadScript(
			[{ id: '_meta', name: 'Wolf Hollow', game: GAME }, entry('elk', 'antlered')],
			data
		);
		expect(loaded.problems.map((p) => p.message).join()).toContain('unknown character type');
	});

	it('checks the bag by the game’s own counts', () => {
		const { script } = wolfHollow();
		const characters = new Map<string, Character>(script.characters.map((c) => [c.id, c]));
		const base = {
			script,
			scriptOrder: [...characters.keys()],
			lookup: (id: string) => characters.get(id)
		};
		const right = analyseSelection({
			...base,
			players: 6,
			selection: { homesteader: 1, miller: 1, smith: 1, baker: 1, mountainman: 1, alpha: 1 }
		});
		expect(right.expected).toEqual({ villager: [4], mountainman: [1], wolf: [1] });
		expect(right.chosen).toEqual({ villager: 4, mountainman: 1, wolf: 1 });
		expect(right.warnings.filter((w) => w.code === 'count-mismatch')).toEqual([]);

		const wrong = analyseSelection({
			...base,
			players: 6,
			selection: { homesteader: 1, miller: 1, smith: 1, mountainman: 1, alpha: 1, cub: 1 }
		});
		expect(wrong.warnings.filter((w) => w.code === 'count-mismatch')).toHaveLength(2);
	});

	it('takes any count the host may pick, and gives everyone else the seats left', () => {
		const picks = {
			villager: { kind: 'rest' },
			mountainman: { kind: 'range', min: 0, max: 1 },
			wolf: { kind: 'range', min: 1, max: 2 }
		};
		const read = readGame({ ...GAME, setup: { ...GAME.setup, counts: picks } });
		if (!read.ok) throw new Error(read.issues.join('\n'));
		const { script } = wolfHollow();
		const lookup = (id: string) => script.characters.find((c) => c.id === id);
		const check = (...ids: string[]) =>
			analyseSetup({
				players: 6,
				inPlay: ids.flatMap((id) => lookup(id) ?? []),
				ruleset: read.ruleset
			});
		const some = check('homesteader', 'miller', 'smith', 'baker', 'alpha', 'cub');
		expect(some.expected).toEqual({ villager: [3, 4, 5], mountainman: [0, 1], wolf: [1, 2] });
		expect(some.usual).toEqual(some.expected);
		expect(some.warnings.filter((w) => w.code === 'count-mismatch')).toEqual([]);
		const none = check('homesteader', 'miller', 'smith', 'baker', 'mountainman');
		expect(none.warnings.filter((w) => w.code === 'count-mismatch')).not.toEqual([]);
	});

	it('fills a random bag by the game’s own counts', () => {
		const { script } = wolfHollow();
		const characters = script.characters;
		const lookup = (id: string) => characters.find((c) => c.id === id);
		let seed = 1;
		const selection = randomSelection({
			script,
			scriptCharacters: characters,
			scriptOrder: characters.map((c) => c.id),
			players: 7,
			selection: {},
			lookup,
			random: () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
		});
		const counts: Record<string, number> = {};
		for (const [id, n] of Object.entries(selection))
			counts[lookup(id)!.type] = (counts[lookup(id)!.type] ?? 0) + n;
		expect(counts).toEqual({ villager: 4, mountainman: 1, wolf: 2 });
	});
});

describe('how many of a type a game deals', () => {
	it('is the fewest and most over its player counts', () => {
		const read = readGame(GAME);
		if (!read.ok) throw new Error(read.issues.join('; '));
		expect(typeCountRange(read.ruleset, 'villager')).toEqual({ least: 3, most: 4 });
		expect(typeCountRange(read.ruleset, 'mountainman')).toEqual({ least: 1, most: 1 });
		expect(typeCountRange(MAIN_GAME, 'minion')).toEqual({ least: 1, most: 3 });
	});

	it('is unknown for a type the bag never deals', () => {
		expect(typeCountRange(MAIN_GAME, 'traveller')).toBeUndefined();
		expect(typeCountRange(MAIN_GAME, 'fabled')).toBeUndefined();
	});

	it('is unknown with no setup sheet, where the host picks', () => {
		const read = readGame({ ...GAME, setup: { min: 5, max: 7 } });
		if (!read.ok) throw new Error(read.issues.join('; '));
		expect(typeCountRange(read.ruleset, 'villager')).toBeUndefined();
	});
});
