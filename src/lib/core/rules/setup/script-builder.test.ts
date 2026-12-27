/**
 * Script builder order and output. Order is TPI's Sort Order (sort-order.ts), grouped by type
 * as on every official script, e.g. Trouble Brewing.
 */
import { describe, expect, it } from 'vitest';
import { loadScript } from '#lib/core/data/script.ts';
import { sortByStandardOrder } from '#lib/core/data/sort-order.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import { setLibraryGames } from '#lib/core/data/ruleset/moved-games.ts';
import {
	builtScriptJson,
	expectedScriptCounts,
	scriptOrder,
	usualScriptCounts
} from './script-builder.ts';
import { WEREWOLF, addTestGames, BAR_THE_DOORS } from '#lib/core/testing/games/index.ts';
import { TEENSYVILLE } from '#lib/core/testing/game-modes/index.ts';

addTestGames();

const data = testGameData();

describe('scriptOrder', () => {
	it('groups by type: Townsfolk, Outsiders, Minions, Demons, then Travellers and Fabled', () => {
		expect(
			scriptOrder(
				['houseexceptions', 'outlaw', 'quickdraw', 'railroadtycoon', 'hiredhand', 'cardcounter'],
				data
			).map((id) => data.byId.get(id)!.type)
		).toEqual(['townsfolk', 'outsider', 'minion', 'demon', 'traveller', 'fabled']);
	});

	it("uses TPI's Sort Order within a type, whatever order they were picked in", () => {
		const picked = ['coroner', 'barkeep', 'pianoplayer', 'cardcounter'];
		const sorted = sortByStandardOrder(picked.map((id) => data.byId.get(id)!)).map((c) => c.id);
		expect(scriptOrder(picked, data)).toEqual(sorted);
		expect(scriptOrder([...picked].reverse(), data)).toEqual(sorted);
	});

	it('drops unknown ids and repeats', () => {
		expect(scriptOrder(['cardcounter', 'nobody', 'cardcounter'], data)).toEqual(['cardcounter']);
	});
});

describe('builtScriptJson', () => {
	it('writes _meta then ids, and loads back without problems', () => {
		const json = builtScriptJson(['outlaw', 'cardcounter'], { name: ' Mine ', author: '' }, data);
		expect(json).toEqual([{ id: '_meta', name: 'Mine' }, 'cardcounter', 'outlaw']);
		const result = loadScript(json, data);
		expect(result.problems.filter((p) => p.severity !== 'info')).toEqual([]);
		expect(result.script?.name).toBe('Mine');
	});

	// Trevor, 2026-12-18: the Script builder chooses the game it is built for.
	it('carries a game from the Library whole, and names the main game', () => {
		const settler = { id: 'settler', name: 'Settler', team: 'villager', ability: 'None.' };
		const details = { name: 'W', author: '', game: BAR_THE_DOORS.id };
		const json = builtScriptJson(['settler'], details, data, { settler });
		expect(json[0]).toEqual({ id: '_meta', name: 'W', game: BAR_THE_DOORS });
		expect(loadScript(json, data).script?.meta.ruleset).toBe(BAR_THE_DOORS.id);
		expect(
			builtScriptJson(['cardcounter'], { name: 'B', author: '', game: MAIN_GAME.id }, data)[0]
		).toEqual({
			id: '_meta',
			name: 'B',
			ruleset: MAIN_GAME.id
		});
	});

	it('names the game that comes with the app, which every device has', () => {
		setLibraryGames(() => [
			{ ruleset: MAIN_GAME, characters: [], scripts: [], comesWithApp: true }
		]);
		const details = { name: 'B', author: '', game: MAIN_GAME.id };
		expect(builtScriptJson(['cardcounter'], details, data)).toEqual([
			{ id: '_meta', name: 'B', ruleset: MAIN_GAME.id },
			'cardcounter'
		]);
		addTestGames();
	});

	it('keeps the author when given', () => {
		expect(builtScriptJson(['cardcounter'], { name: '', author: 'Trevor' }, data)[0]).toEqual({
			id: '_meta',
			name: '',
			author: 'Trevor'
		});
	});

	// Trevor, 2026-12-13: our own scripts carry a description too.
	it('keeps the description when given, and it loads back', () => {
		const details = { name: 'D', author: '', description: ' A **fast** script.\n- one\n- two ' };
		const json = builtScriptJson(['cardcounter'], details, data);
		expect(json[0]).toEqual({
			id: '_meta',
			name: 'D',
			description: 'A **fast** script.\n- one\n- two'
		});
		expect(loadScript(json, data).script?.meta.description).toBe(
			'A **fast** script.\n- one\n- two'
		);
		expect(builtScriptJson(['cardcounter'], { ...details, description: '  ' }, data)[0]).toEqual({
			id: '_meta',
			name: 'D'
		});
	});

	// Trevor, 2026-10-18: a version number can be set in the builder.
	it('keeps the version when given, and it loads back', () => {
		const json = builtScriptJson(
			['cardcounter'],
			{ name: 'V', author: '', version: ' 1.2 ' },
			data
		);
		expect(json[0]).toEqual({ id: '_meta', name: 'V', version: '1.2' });
		expect(loadScript(json, data).script?.meta.version).toBe('1.2');
		expect(
			builtScriptJson(['cardcounter'], { name: 'V', author: '', version: ' ' }, data)[0]
		).toEqual({
			id: '_meta',
			name: 'V'
		});
	});

	it('writes homebrew characters as their objects, sorted with the rest', () => {
		const homebrew = {
			lantern: {
				id: 'lantern',
				name: 'Lantern',
				team: 'outsider',
				ability: 'You start knowing 1 player.'
			},
			broken: { id: 'broken', name: 'Broken', team: 'nonsense', ability: '' }
		};
		const json = builtScriptJson(
			['outlaw', 'lantern', 'broken', 'cardcounter'],
			{ name: 'Mixed', author: '' },
			data,
			homebrew
		);
		expect(json).toEqual([
			{ id: '_meta', name: 'Mixed' },
			'cardcounter',
			homebrew.lantern,
			'outlaw'
		]);
		const result = loadScript(json, data);
		expect(result.script?.homebrew).toEqual(['lantern']);
	});
});

describe('a script’s rules', () => {
	const built = (rules: object) =>
		builtScriptJson(['outlaw'], { name: 'Ruled', author: '', rules }, data)[0];

	it('go in its details, its lines without empty ones', () => {
		const specialRules = [{ id: 'quiet-days' }];
		expect(built({ bootlegger: ['One. ', ''], specialRules })).toEqual({
			id: '_meta',
			name: 'Ruled',
			bootlegger: ['One.'],
			specialRules
		});
	});

	it('leave no trace when there are none, nor a block without its lines', () => {
		expect(built({ bootlegger: [''], bootleggerRules: {}, specialRules: [] })).toEqual({
			id: '_meta',
			name: 'Ruled'
		});
	});
});

describe('expectedScriptCounts', () => {
	it("is the game's usual counts, or its game mode's, when nothing is set", () => {
		expect(expectedScriptCounts(usualScriptCounts(MAIN_GAME))).toEqual({
			townsfolk: 13,
			outsider: 4,
			minion: 4,
			demon: 4
		});
		expect(expectedScriptCounts(usualScriptCounts(MAIN_GAME, TEENSYVILLE))).toEqual({
			townsfolk: 6,
			outsider: 2,
			minion: 2,
			demon: 2
		});
	});

	it('has none for a game whose scripts have no usual counts', () => {
		expect(expectedScriptCounts(usualScriptCounts(WEREWOLF))).toEqual({});
	});

	it('takes a type the builder set in place of the usual one', () => {
		// Trevor (2026-10-26): some scripts have 1 Demon, some 5 or 6 Outsiders or Minions.
		expect(expectedScriptCounts(usualScriptCounts(MAIN_GAME), { demon: 1, outsider: 6 })).toEqual({
			townsfolk: 13,
			outsider: 6,
			minion: 4,
			demon: 1
		});
		expect(
			expectedScriptCounts(usualScriptCounts(MAIN_GAME, TEENSYVILLE), { minion: 0 }).minion
		).toBe(0);
	});
});
