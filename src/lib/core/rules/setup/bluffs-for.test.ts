/**
 * Who is shown the bluffs (Trevor, 2026-12-22). Demon Info, with its three bluffs, needs 7 or
 * more players: Glossary. The abilities quoted are the
 * official ones in roles.json.
 */
import { describe, expect, it } from 'vitest';
import { testGameData } from '#lib/core/testing/game-data.ts';
import { believerBluffsFor, bluffsFor } from './bluffs-for.ts';

const data = testGameData();
const get = (...ids: string[]) => ids.map((id) => data.byId.get(id)!);
const FROM = 7;
const [imp, summoner, lunatic, lilmonsta] = get(
	'outlaw',
	'rainmaker',
	'pretender',
	'babyinthebasket'
);

describe('who is shown the bluffs', () => {
	it('is the Demon chosen, or nobody named yet', () => {
		expect(bluffsFor(get('cardcounter', 'apothecary', 'outlaw'), 7, FROM)).toEqual({
			shown: true,
			character: imp
		});
		expect(bluffsFor(get('cardcounter'), 7, FROM)).toEqual({ shown: true, character: undefined });
	});

	it('is the Rainmaker, at any player count: "You get 3 bluffs"', () => {
		for (const players of [5, 7])
			expect(bluffsFor(get('cardcounter', 'rainmaker'), players, FROM)).toEqual({
				shown: true,
				character: summoner
			});
	});

	it('is nobody with Baby in the Basket in play', () => {
		expect(bluffsFor(get('cardcounter', 'babyinthebasket'), 9, FROM)).toEqual({
			shown: false,
			because: { character: lilmonsta }
		});
	});

	it('is nobody with too few players, unless the Holding Fire is in play', () => {
		expect(bluffsFor(get('cardcounter', 'outlaw'), 6, FROM)).toEqual({
			shown: false,
			because: { players: 7 }
		});
		expect(bluffsFor(get('cardcounter', 'outlaw', 'holdingfire'), 6, FROM)).toEqual({
			shown: true,
			character: imp
		});
	});
});

describe('the bluffs of a player who believes they are the Demon', () => {
	it('are the Pretender’s with enough players, and nobody’s under that', () => {
		const inPlay = get('cardcounter', 'pretender', 'outlaw');
		expect(believerBluffsFor(lunatic, inPlay, 7, FROM)).toEqual({
			shown: true,
			character: lunatic
		});
		expect(believerBluffsFor(lunatic, inPlay, 6, FROM)).toEqual({
			shown: false,
			because: { players: 7 }
		});
	});
});
