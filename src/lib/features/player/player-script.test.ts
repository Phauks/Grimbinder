import { describe, expect, it } from 'vitest';
import { editionScript, loadScript } from '#lib/core/data/index.ts';
import { testGameData } from '#lib/core/testing/game-data.ts';
import {
	gameSheetCharacters,
	groupByType,
	jinxesOnlyName,
	sheetRuleCharacters,
	playerJinxes,
	playerNight,
	scriptVersion,
	sheetCharacters
} from './player-script.ts';

const data = testGameData();
const tb = editionScript('tb', data)!;

describe('player script view', () => {
	// House Exceptions
	it('leaves the jinxes-only Fabled off the sheet unless asked (Trevor, 2026-11-16)', () => {
		const ids = ['peepingtom', 'illusionist', 'houseexceptions', 'looseheadcount'];
		const listed = ids.map((id) => data.byId.get(id)!);
		expect(sheetRuleCharacters(listed, false).map((c) => c.id)).toEqual([
			'peepingtom',
			'illusionist',
			'looseheadcount'
		]);
		expect(sheetRuleCharacters(listed, true).map((c) => c.id)).toEqual(ids);
		expect(jinxesOnlyName(data)).toBe(data.byId.get('houseexceptions')!.name);
	});

	it('groups Trouble Brewing as on its character sheet', () => {
		// Trouble Brewing: 13 Townsfolk, 4 Outsiders, 4 Minions, 1 Demon.
		expect(groupByType(tb.characters).map((g) => [g.type, g.characters.length])).toEqual([
			['townsfolk', 13],
			['outsider', 4],
			['minion', 4],
			['demon', 1]
		]);
	});

	it('lists a type in the group its game shows it with', () => {
		const groups = groupByType(tb.characters, undefined, (type) =>
			type === 'minion' ? 'demon' : type
		);
		expect(groups.map((g) => [g.type, g.characters.length])).toEqual([
			['townsfolk', 13],
			['outsider', 4],
			['demon', 5]
		]);
	});

	it("adds an edition's recommended Travellers to its sheet", () => {
		// Trouble Brewing: Fall Guy, Quick Draw, Panhandler,
		// Election Official and Vote Snatcher are its Travellers.
		const travellers = groupByType(sheetCharacters(tb, data)).find((g) => g.type === 'traveller');
		expect(travellers?.characters.map((c) => c.id).sort()).toEqual(
			['panhandler', 'electionofficial', 'quickdraw', 'fallguy', 'votesnatcher'].sort()
		);
		const custom = { ...tb, edition: undefined, characters: tb.characters.slice(0, 3) };
		expect(sheetCharacters(custom, data)).toEqual(custom.characters);
	});

	// House Brew; the World Cup 2025 scripts carry their
	// rule as `_meta.bootlegger` (https://botc-script-viewer.sthom.kiwi/wc25/).
	it("shows the script's rules on the House Brew, adding it when the script doesn't list it", () => {
		const meta = { ...tb.meta, bootlegger: ['A made-up rule.'] };
		const custom = { ...tb, edition: undefined, meta, characters: tb.characters.slice(0, 3) };
		const shown = sheetCharacters(custom, data);
		expect(shown.slice(0, 3)).toEqual(custom.characters);
		expect(shown[3]).toMatchObject({ id: 'housebrew', type: 'loric', ability: 'A made-up rule.' });
		const listed = { ...custom, characters: [...custom.characters, data.byId.get('housebrew')!] };
		expect(sheetCharacters(listed, data).filter((c) => c.id === 'housebrew')).toHaveLength(1);
	});

	it('lists the night order as names only, with Minion and Demon info on the first night', () => {
		const first = playerNight(tb, data, 'first');
		const ids = first.entries.map((e) => (e.kind === 'marker' ? e.id : e.character.id));
		expect(ids[0]).toBe('dusk');
		expect(ids.at(-1)).toBe('dawn');
		expect(ids.indexOf('minioninfo')).toBeLessThan(ids.indexOf('demoninfo'));
		expect(ids).toContain('apothecary');
		expect(ids).not.toContain('outlaw');
		const other = playerNight(tb, data, 'other');
		expect(other.entries.some((e) => e.kind === 'character' && e.character.id === 'outlaw')).toBe(
			true
		);
	});

	it('has no jinxes on Trouble Brewing, and finds them on a script that has a pair', () => {
		expect(playerJinxes(tb, data)).toEqual([]);
		const pair = {
			...tb,
			characters: [data.byId.get('peepingtom')!, data.byId.get('jinxedcoin')!]
		};
		expect(playerJinxes(pair, data)).toHaveLength(1);
	});
});

describe('scriptVersion', () => {
	it('is the BotC Scripts version, and nothing for other sources or a blank version', () => {
		expect(scriptVersion({ source: { kind: 'connector', version: '1.2' } })).toBe('1.2');
		expect(scriptVersion({ source: { kind: 'connector', version: '' } })).toBeUndefined();
		expect(scriptVersion({ source: { kind: 'edition' } })).toBeUndefined();
		expect(scriptVersion(undefined)).toBeUndefined();
		// A built script's own version (Trevor, 2026-10-18).
		expect(scriptVersion({ source: { kind: 'built' } }, { version: '1.2' })).toBe('1.2');
		expect(scriptVersion({ source: { kind: 'connector', version: '3' } }, { version: '1' })).toBe(
			'3'
		);
		expect(scriptVersion(undefined, { version: ' ' })).toBeUndefined();
	});

	describe('in a game, Travellers not in play have no night steps', () => {
		// Elven Court (GrayPockets) lists the Coffee Wagon and its own Gremlin, a Traveller that wakes
		// on other nights, and names the Coffee Wagon in its `_meta` first night order. With neither
		// in play, the game's Night tab showed both (Trevor, 2026-11-12).
		const court = loadScript(
			[
				{ id: '_meta', name: 'Court', firstNight: ['dusk', 'coffeewagon', 'hexer', 'dawn'] },
				'hexer',
				'cattlebaron',
				'outlaw',
				'coffeewagon',
				{
					id: 'gremlin',
					name: 'Gremlin',
					team: 'traveller',
					ability: 'Each night*, something may happen to you.',
					otherNight: 99.5,
					otherNightReminder: 'Check on the Gremlin.'
				}
			],
			data
		).script!;
		const steps = (night: 'first' | 'other', inPlay?: string[], travellers?: string[]) =>
			playerNight(
				court,
				data,
				night,
				gameSheetCharacters(
					court.characters,
					data.byId,
					inPlay,
					travellers?.map((characterId) => ({ characterId }))
				)
			).entries.flatMap((e) => (e.kind === 'character' ? [e.character.id] : []));

		it('leaves them out once the game says who plays', () => {
			const seated = ['hexer', 'cattlebaron', 'outlaw'];
			expect(steps('first', seated, [])).not.toContain('coffeewagon');
			expect(steps('other', seated, [])).not.toContain('gremlin');
			expect(steps('other', seated, [])).toEqual(
				expect.arrayContaining(['hexer', 'cattlebaron', 'outlaw'])
			);
		});

		it('keeps one the town knows is in play', () => {
			expect(steps('first', ['hexer', 'outlaw'], ['coffeewagon'])).toContain('coffeewagon');
			expect(steps('other', ['hexer', 'outlaw', 'gremlin'])).toContain('gremlin');
		});

		it('keeps every Traveller on the script outside a game', () => {
			expect(steps('first')).toContain('coffeewagon');
			expect(steps('other')).toContain('gremlin');
		});
	});
});
