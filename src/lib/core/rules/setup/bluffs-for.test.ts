/**
 * Who is shown the bluffs (Trevor, 2026-12-22). Demon Info, with its three bluffs, needs 7 or
 * more players: https://wiki.bloodontheclocktower.com/Glossary. The abilities quoted are the
 * official ones in roles.json.
 */
import { describe, expect, it } from 'vitest';
import { committedGameData } from '#lib/core/testing/committed-data.ts';
import { believerBluffsFor, bluffsFor } from './bluffs-for.ts';

const data = committedGameData();
const get = (...ids: string[]) => ids.map((id) => data.byId.get(id)!);
const FROM = 7;
const [imp, summoner, lunatic, lilmonsta] = get('imp', 'summoner', 'lunatic', 'lilmonsta');

describe('who is shown the bluffs', () => {
	it('is the Demon chosen, or nobody named yet', () => {
		expect(bluffsFor(get('chef', 'poisoner', 'imp'), 7, FROM)).toEqual({
			shown: true,
			character: imp
		});
		expect(bluffsFor(get('chef'), 7, FROM)).toEqual({ shown: true, character: undefined });
	});

	it('is the Summoner, at any player count: "You get 3 bluffs"', () => {
		for (const players of [5, 7])
			expect(bluffsFor(get('chef', 'summoner'), players, FROM)).toEqual({
				shown: true,
				character: summoner
			});
	});

	it("is nobody with Lil' Monsta in play", () => {
		expect(bluffsFor(get('chef', 'lilmonsta'), 9, FROM)).toEqual({
			shown: false,
			because: { character: lilmonsta }
		});
	});

	it('is nobody with too few players, unless the Toymaker is in play', () => {
		expect(bluffsFor(get('chef', 'imp'), 6, FROM)).toEqual({
			shown: false,
			because: { players: 7 }
		});
		expect(bluffsFor(get('chef', 'imp', 'toymaker'), 6, FROM)).toEqual({
			shown: true,
			character: imp
		});
	});
});

describe('the bluffs of a player who believes they are the Demon', () => {
	it('are the Lunatic’s with enough players, and nobody’s under that', () => {
		const inPlay = get('chef', 'lunatic', 'imp');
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
