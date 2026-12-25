import { describe, expect, it } from 'vitest';
import { testGameData, testGameCharacters } from '#lib/core/testing/game-data.ts';
import { BASE_DISTRIBUTION } from '#lib/core/rules/setup/distribution.ts';
import { rulesOf } from '#lib/core/data/rules-of.ts';
import { gameCharacters } from '#lib/core/data/game-characters.ts';
import {
	gameLabData,
	labGame,
	labOpponents,
	stepCharacter,
	withCustomCharacters,
	type LabSetup
} from './lab-game.ts';
import { addTestGames, WEREWOLF } from '#lib/core/testing/games/index.ts';

// The Character Lab (M37): opponents come from the data, and a lab game seats the locked
// characters first and fills the rest to the standard counts (src/lib/core/rules/setup/distribution.ts).

const data = testGameData();
const typeOf = (id: string) => data.byId.get(id)!.type;

/** A repeatable stand-in for Math.random. */
function seeded(seed = 1): () => number {
	let s = seed;
	return () => {
		s = (s * 16807) % 2147483647;
		return (s - 1) / 2147483646;
	};
}

/** How many of each type `ids` holds, with every seated type listed (0 for none). */
function countTypes(ids: readonly string[]) {
	const out: Record<string, number> = { townsfolk: 0, outsider: 0, minion: 0, demon: 0 };
	for (const id of ids) out[typeOf(id)] = (out[typeOf(id)] ?? 0) + 1;
	return out;
}

describe('labOpponents', () => {
	it('lists every character jinxed with a locked one, with its jinxes', () => {
		const expected = data.jinxes.all
			.filter(({ characters }) => characters.includes('rainmaker'))
			.map(({ characters }) => characters.find((id) => id !== 'rainmaker'));
		const opponents = labOpponents(data, ['rainmaker'], { kind: 'jinxes' });
		expect(opponents.map((o) => o.id)).toEqual(expected);
		for (const o of opponents) expect(o.jinxes).toHaveLength(1);
	});

	it('joins the jinxes of every locked character, each partner once', () => {
		const one = labOpponents(data, ['jackofalltrades'], { kind: 'jinxes' }).map((o) => o.id);
		const two = labOpponents(data, ['jackofalltrades', 'rainmaker'], { kind: 'jinxes' }).map(
			(o) => o.id
		);
		expect(new Set(two).size).toBe(two.length);
		for (const id of one) expect(two).toContain(id);
	});

	it('keeps a list in its order, leaving out the locked ones and unknown ids', () => {
		const listed = labOpponents(data, ['jackofalltrades'], {
			kind: 'listed',
			ids: ['pathfinder', 'jackofalltrades', 'nobody', 'cardcounter']
		});
		expect(listed.map((o) => o.id)).toEqual(['pathfinder', 'cardcounter']);
		expect(listed[0].jinxes).toHaveLength(1);
	});

	it('takes every character when the list is the whole table', () => {
		const all = labOpponents(data, ['jackofalltrades', 'schoolteacher'], {
			kind: 'listed',
			ids: data.characters.map((c) => c.id)
		});
		expect(all).toHaveLength(data.characters.length - 2);
	});

	it('gives a character with no jinx with the locked ones no jinxes', () => {
		const [chef] = labOpponents(data, ['jackofalltrades'], {
			kind: 'listed',
			ids: ['cardcounter']
		});
		expect(chef.jinxes).toEqual([]);
	});
});

describe('labGame', () => {
	it('seats the locked characters first, then the opponent, filling to the counts', () => {
		const game = labGame(
			data,
			{
				playerCount: 12,
				locked: ['jackofalltrades', 'schoolteacher'],
				opponent: 'pathfinder',
				place: 'in-play',
				filler: 'tb'
			},
			seeded()
		);
		expect(game.seats).toHaveLength(12);
		expect(game.seats.slice(0, 3)).toEqual(['jackofalltrades', 'schoolteacher', 'pathfinder']);
		expect(new Set(game.seats).size).toBe(12);
		expect(countTypes(game.seats)).toEqual(BASE_DISTRIBUTION[12]);
		for (const id of game.seats) expect(game.script).toContain(id);
		expect(game.ruleCharacters).toEqual([]);
	});

	it('keeps an opponent that is only on the script off every seat', () => {
		const game = labGame(
			data,
			{
				playerCount: 8,
				locked: ['jackofalltrades'],
				opponent: 'cardcounter',
				place: 'script',
				filler: 'tb'
			},
			seeded(7)
		);
		expect(game.seats).not.toContain('cardcounter');
		expect(game.script).toContain('cardcounter');
		expect(game.bluffs).not.toContain('cardcounter');
	});

	it('makes a bluffed opponent the first Demon bluff', () => {
		const game = labGame(
			data,
			{ playerCount: 8, locked: ['outlaw'], opponent: 'cardcounter', place: 'bluff', filler: 'tb' },
			seeded(3)
		);
		expect(game.bluffs[0]).toBe('cardcounter');
		expect(game.bluffs).toHaveLength(3);
		for (const id of game.bluffs) expect(game.seats).not.toContain(id);
	});

	it('puts Fabled and Loric in play, never on a seat', () => {
		const fabled = data.characters.find((c) => c.type === 'fabled')!.id;
		const game = labGame(
			data,
			{ playerCount: 7, locked: [fabled], opponent: 'cardcounter', place: 'in-play', filler: 'tb' },
			seeded()
		);
		expect(game.ruleCharacters).toEqual([fabled]);
		expect(game.seats).not.toContain(fabled);
		expect(game.seats[0]).toBe('cardcounter');
		expect(countTypes(game.seats)).toEqual(BASE_DISTRIBUTION[7]);
	});

	it('fills from any official character when the edition runs out of a type', () => {
		// Trouble Brewing has one Demon; three locked Demons from other editions fill the Demon count.
		const game = labGame(
			data,
			{
				playerCount: 15,
				locked: ['revenant', 'rattlesnake', 'twogundevil'],
				place: 'in-play',
				filler: 'tb'
			},
			seeded()
		);
		expect(game.seats).toHaveLength(15);
		expect(new Set(game.seats).size).toBe(15);
	});

	it('seats a Traveller outside the counts', () => {
		const traveller = data.characters.find((c) => c.type === 'traveller')!.id;
		const game = labGame(
			data,
			{ playerCount: 9, locked: [traveller], place: 'in-play', filler: 'bmr' },
			seeded()
		);
		const { traveller: travellers, ...rest } = countTypes(game.seats);
		expect(travellers).toBe(1);
		expect(rest).toEqual(BASE_DISTRIBUTION[8]);
	});
});

describe('labGame follows the setup rules', () => {
	const game = (setup: Partial<LabSetup> & { locked: string[] }, seed = 1) =>
		labGame(data, { playerCount: 8, place: 'in-play', filler: 'all', ...setup }, seeded(seed));

	// Baby in the Basket
	it('Baby in the Basket is on the script but no seat, and one more Minion is dealt', () => {
		for (const seed of [1, 2, 3, 4, 5]) {
			const g = game({ locked: ['babyinthebasket'] }, seed);
			expect(g.seats).not.toContain('babyinthebasket');
			expect(g.script).toContain('babyinthebasket');
			expect(countTypes(g.seats)).toEqual({ townsfolk: 5, outsider: 1, minion: 2, demon: 0 });
		}
	});

	// Baby in the Basket
	it('Baby in the Basket as the opponent in play is not seated either', () => {
		const g = game({ locked: ['apothecary'], opponent: 'babyinthebasket' });
		expect(g.seats).not.toContain('babyinthebasket');
		expect(countTypes(g.seats).demon).toBe(0);
	});

	// Railroad Tycoon
	it('the Railroad Tycoon adds two Outsiders', () => {
		const g = game({ playerCount: 7, locked: ['railroadtycoon'] });
		expect(countTypes(g.seats)).toEqual({ townsfolk: 3, outsider: 2, minion: 1, demon: 1 });
	});

	// The Posse
	it('The Posse fills most seats with The Posse and deals no Minion', () => {
		const g = game({ playerCount: 10, locked: ['theposse'] });
		const legion = g.seats.filter((id) => id === 'theposse').length;
		expect(legion).toBeGreaterThan(5);
		expect(countTypes(g.seats).minion).toBe(0);
		expect(countTypes(g.seats).demon).toBe(legion);
	});

	// Bell Ringer
	it('the Bell Ringer brings the Cattle Baron into play', () => {
		const g = game({ locked: ['bellringer'] });
		expect(g.seats.slice(0, 2)).toEqual(['bellringer', 'cattlebaron']);
		expect(countTypes(g.seats)).toEqual(BASE_DISTRIBUTION[8]);
	});

	// Patsy
	it('the Patsy sits next to the Demon', () => {
		for (const seed of [1, 2, 3, 4, 5]) {
			const seats = game({ locked: ['patsy'] }, seed).seats;
			const sides = [seats[1], seats.at(-1)!].map(typeOf);
			expect(sides).toContain('demon');
		}
	});

	// Drunk
	it('the Drunk thinks they are a Townsfolk not in play', () => {
		const g = game({ locked: ['impostor'] });
		expect(g.standIns).toHaveLength(1);
		const { seat, shows } = g.standIns[0];
		expect(g.seats[seat]).toBe('impostor');
		expect(typeOf(shows)).toBe('townsfolk');
		expect(g.seats).not.toContain(shows);
		expect(g.script).toContain(shows);
	});

	// Patsy
	it('the Patsy thinks they are a Townsfolk not in play', () => {
		const g = game({ locked: ['patsy'] });
		const { seat, shows } = g.standIns[0];
		expect(g.seats[seat]).toBe('patsy');
		expect(typeOf(shows)).toBe('townsfolk');
		expect(g.seats).not.toContain(shows);
	});

	it('with setup tokens off, no one thinks they are someone else', () => {
		expect(game({ locked: ['impostor'], setupTokens: false }).standIns).toEqual([]);
	});

	// Jinxed Coin
	it('fills no seat with a character jinxed out by one in play', () => {
		for (const seed of [1, 2, 3, 4, 5]) {
			const seats = game({ playerCount: 15, locked: ['jinxedcoin'] }, seed).seats;
			for (const id of [
				'railroadtycoon',
				'cattlerustler',
				'bloodbrother',
				'taxidermist',
				'peepingtom',
				'blacklace'
			])
				expect(seats).not.toContain(id);
		}
	});

	it('fills with characters that change no setup, so only the chosen ones do', () => {
		for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
			const g = game({ playerCount: 12, locked: ['cardcounter'] }, seed);
			expect(countTypes(g.seats)).toEqual(BASE_DISTRIBUTION[12]);
			for (const id of g.seats.slice(1))
				expect(rulesOf(id, testGameCharacters())?.setupModifier?.ops ?? []).toEqual([]);
		}
	});

	it('with every character, fills from any edition and keeps the script to the game', () => {
		const g = game({ playerCount: 12, locked: ['cardcounter'] }, 9);
		expect(g.seats).toHaveLength(12);
		expect(g.script).toHaveLength(12 + g.bluffs.length);
		for (const id of g.bluffs) expect(g.seats).not.toContain(id);
	});
});

// Trevor, 2026-12-18: the Character analyzer chooses the game it tests in.
describe('a lab game of another game', () => {
	addTestGames();
	const werewolf = gameLabData(data, gameCharacters(WEREWOLF.id, data));

	it("lists that game's characters only, with no jinxes", () => {
		expect(werewolf.characters.map((c) => c.id)).toEqual(['villager', 'seer', 'werewolf']);
		expect(werewolf.jinxes.all).toEqual([]);
	});

	it("deals by that game's table, filling with copies of the characters that repeat", () => {
		const game = labGame(
			werewolf,
			{
				playerCount: 8,
				locked: ['seer'],
				place: 'in-play',
				filler: 'all',
				ruleset: WEREWOLF
			},
			seeded()
		);
		expect(game.seats).toHaveLength(8);
		expect(game.seats[0]).toBe('seer');
		// Werewolf's table for 8: 6 Villagers and 2 Werewolves (its game file).
		const count = (id: string) => game.seats.filter((s) => s === id).length;
		expect([count('seer') + count('villager'), count('werewolf')]).toEqual([6, 2]);
	});
});

describe('stepCharacter', () => {
	const ids = data.characters.map((c) => c.id);

	it('goes to the next or previous character in roles.json order, wrapping round', () => {
		expect(stepCharacter(data, ids[0], 1)).toBe(ids[1]);
		expect(stepCharacter(data, ids[1], -1)).toBe(ids[0]);
		expect(stepCharacter(data, ids[0], -1)).toBe(ids.at(-1));
	});

	it('skips the other locked characters', () => {
		expect(stepCharacter(data, ids[0], 1, [ids[1]])).toBe(ids[2]);
	});

	it('with jinxed only, lands only on characters with a jinx', () => {
		let id = 'jackofalltrades';
		for (let i = 0; i < 5; i++) {
			id = stepCharacter(data, id, 1, [], true)!;
			expect(data.jinxes.byCharacter.get(id)?.length).toBeGreaterThan(0);
		}
	});
});

// Plan M63 (Trevor, 2026-11-05: "functionality available to test custom characters").
describe('withCustomCharacters', () => {
	const custom = { ...data.byId.get('cardcounter')!, id: 'lanternkeeper', name: 'Lantern Keeper' };
	const jinx = { characters: ['lanternkeeper', 'jackofalltrades'] as const, reason: 'Test jinx.' };
	const lab = withCustomCharacters(data, [custom], [jinx]);

	it('adds the custom character and its own jinx, so the lab tests it like any other', () => {
		expect(lab.byId.get('lanternkeeper')?.name).toBe('Lantern Keeper');
		expect(lab.custom?.has('lanternkeeper')).toBe(true);
		expect(labOpponents(lab, ['lanternkeeper'], { kind: 'jinxes' }).map((o) => o.id)).toEqual([
			'jackofalltrades'
		]);
		expect(labOpponents(lab, ['jackofalltrades'], { kind: 'jinxes' }).map((o) => o.id)).toContain(
			'lanternkeeper'
		);
	});

	it('seats the custom character when chosen, and never deals it to the other seats', () => {
		for (let seed = 1; seed <= 20; seed++) {
			const chosen = labGame(
				lab,
				{ playerCount: 10, locked: ['lanternkeeper'], place: 'in-play', filler: 'all' },
				seeded(seed)
			);
			expect(chosen.seats[0]).toBe('lanternkeeper');
			expect(chosen.script).toContain('lanternkeeper');
			const other = labGame(
				lab,
				{ playerCount: 15, locked: ['jackofalltrades'], place: 'in-play', filler: 'all' },
				seeded(seed)
			);
			expect(other.seats).not.toContain('lanternkeeper');
		}
	});

	it('leaves the official data as it is when there are none', () => {
		expect(withCustomCharacters(data, [], [])).toBe(data);
	});
});
