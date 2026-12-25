/**
 * Which causes of death are valid for one player, given the grimoire. Each scenario
 * paraphrases the wiki page it encodes:
 * - Gunfighter (only the Demon dies; a Loner may register as it)
 * - Loner, /Peeping Tom (false registration)
 * - Battering Ram (a nominee who is not the Demon dies)
 * - Coyote (only good players die; Faux Paw registers evil)
 * - Newlywed (a Townsfolk nominator is executed)
 * - Shakedown Artist (kills an alive neighbour)
 * - Dynamiter (only its own death)
 * - Baby in the Basket (the babysitter is the Demon)
 * - Apothecary (a poisoned player's ability does nothing)
 * - Buzzard, /Understudy, /Jack of All Trades (a gained ability
 *   kills only as the character it came from)
 * - Exile, /Travellers (Travellers are exiled, not
 *   executed; the Storyteller chooses their alignment, maybe later)
 */
import { describe, expect, it } from 'vitest';
import type { CharacterId, Script } from '#lib/core/data/types.ts';
import type { Command } from '#lib/core/engine/index.ts';
import { characterLookup } from '#lib/core/model/characters.ts';
import { castWith, gameData, type CastGame } from '#lib/core/model/fixtures.test-support.ts';
import { validDeathCauses } from './death-causes.ts';

const ids: CharacterId[] = [
	'cardcounter',
	'gunfighter',
	'newlywed',
	'coyote',
	'dynamiter',
	'loner',
	'peepingtom',
	'apothecary',
	'batteringram',
	'outlaw',
	'babyinthebasket',
	'shakedownartist',
	'panhandler',
	'buzzard',
	'understudy',
	'jackofalltrades'
];
const script: Script = { entries: ids.map((id) => ({ kind: 'official', id })) };
const characters = characterLookup(gameData, script);
const scriptGame = castWith({ script, characters });

const add =
	(i: number, characterId: string, label: string) =>
	(s: string[]): Command => ({
		type: 'AddReminder',
		seatId: s[i],
		reminder: { characterId, label }
	});

const causes = (g: CastGame['game'], seat: string) =>
	validDeathCauses(g, seat, characters).map((c) => c.cause);
const entry = (g: CastGame['game'], seat: string, cause: string) =>
	validDeathCauses(g, seat, characters).find((c) => c.cause === cause);

describe('validDeathCauses', () => {
	it('offers executed and the Demon first, and never something else', () => {
		const { game: g, seats } = scriptGame(['cardcounter', 'outlaw']);
		expect(causes(g, seats[0])).toEqual(['execution', 'demon']);
	});

	it('does not offer the Gunfighter for a good player, but does for the Demon', () => {
		const { game: g, seats } = scriptGame(['cardcounter', 'gunfighter', 'outlaw']);
		expect(causes(g, seats[0])).not.toContain('gunfighter');
		expect(entry(g, seats[2], 'gunfighter')).toEqual({
			cause: 'gunfighter',
			kind: 'kills',
			flags: []
		});
	});

	it('offers the Gunfighter for a Loner, flagged as registering as the Demon', () => {
		const { game: g, seats } = scriptGame(['loner', 'gunfighter', 'outlaw']);
		expect(entry(g, seats[0], 'gunfighter')?.flags).toEqual([
			{
				code: 'registers',
				source: { characterId: 'loner', seatId: seats[0] },
				wiki: expect.any(String),
				as: 'demon'
			}
		]);
	});

	it('does not offer the Gunfighter for a poisoned Loner, who registers truly', () => {
		const { game: g, seats } = scriptGame(
			['loner', 'gunfighter', 'outlaw', 'apothecary'],
			add(0, 'apothecary', 'Poisoned')
		);
		expect(causes(g, seats[0])).not.toContain('gunfighter');
	});

	it('offers the Gunfighter for the player babysitting Lil’ Monsta', () => {
		const { game: g, seats } = scriptGame(
			['cardcounter', 'gunfighter', 'babyinthebasket', 'apothecary'],
			add(3, 'babyinthebasket', 'Is The Beast')
		);
		expect(entry(g, seats[3], 'gunfighter')?.flags).toEqual([]);
		expect(causes(g, seats[0])).not.toContain('gunfighter');
	});

	it('does not offer a character nobody has', () => {
		const { game: g, seats } = scriptGame(['cardcounter', 'outlaw']);
		expect(causes(g, seats[1])).not.toContain('gunfighter');
	});

	it('flags the Gunfighter when every Gunfighter is poisoned now', () => {
		const { game: g, seats } = scriptGame(
			['cardcounter', 'gunfighter', 'outlaw', 'apothecary'],
			add(1, 'apothecary', 'Poisoned')
		);
		expect(entry(g, seats[2], 'gunfighter')?.flags).toEqual([
			{ code: 'impaired', seatIds: [seats[1]] }
		]);
	});

	it('offers the Battering Ram only for a player who is not the Demon', () => {
		const { game: g, seats } = scriptGame(['cardcounter', 'batteringram', 'outlaw']);
		expect(causes(g, seats[0])).toContain('batteringram');
		expect(causes(g, seats[2])).not.toContain('batteringram');
	});

	it('offers the Coyote for good players, not evil or Faux Paw ones', () => {
		const { game: g, seats } = scriptGame(
			['cardcounter', 'coyote', 'outlaw', 'dynamiter'],
			add(3, 'coyote', 'Faux Paw')
		);
		expect(causes(g, seats[0])).toContain('coyote');
		expect(causes(g, seats[2])).not.toContain('coyote');
		expect(causes(g, seats[3])).not.toContain('coyote');
	});

	it('offers the Coyote for a Peeping Tom, flagged as registering as good', () => {
		const { game: g, seats } = scriptGame(['peepingtom', 'coyote', 'outlaw']);
		expect(entry(g, seats[0], 'coyote')?.flags.map((f) => f.code)).toEqual(['registers']);
	});

	it('offers the Newlywed only for a Townsfolk nominator', () => {
		const { game: g, seats } = scriptGame(['cardcounter', 'newlywed', 'outlaw', 'dynamiter']);
		expect(causes(g, seats[0])).toContain('newlywed');
		expect(causes(g, seats[3])).not.toContain('newlywed');
		expect(causes(g, seats[2])).not.toContain('newlywed');
	});

	it('offers the Dynamiter only on the Dynamiter', () => {
		const { game: g, seats } = scriptGame(['cardcounter', 'dynamiter', 'outlaw']);
		expect(causes(g, seats[1])).toContain('dynamiter');
		expect(causes(g, seats[0])).not.toContain('dynamiter');
	});

	it('offers the Shakedown Artist only for its alive neighbours, skipping the dead', () => {
		const { game: g, seats } = scriptGame(
			['cardcounter', 'shakedownartist', 'outlaw', 'dynamiter', 'batteringram'],
			(s) => ({
				type: 'SetDead',
				seatId: s[2],
				dead: true
			})
		);
		expect(causes(g, seats[0])).toContain('shakedownartist');
		expect(causes(g, seats[3])).toContain('shakedownartist');
		expect(causes(g, seats[4])).not.toContain('shakedownartist');
	});

	it('offers exiled instead of executed for a Traveller', () => {
		const { game: g, seats } = scriptGame(['cardcounter', 'outlaw', 'panhandler'], (s) => ({
			type: 'SetAlignment',
			seatId: s[2],
			alignment: 'good'
		}));
		expect(causes(g, seats[2])).toEqual(['exile', 'demon']);
		expect(causes(g, seats[0])[0]).toBe('execution');
	});

	it('flags a rule that needs an alignment when a Traveller has none yet', () => {
		const { game: g, seats } = scriptGame(['cardcounter', 'coyote', 'outlaw', 'panhandler']);
		expect(g.seats[seats[3]]).not.toHaveProperty('alignment');
		expect(entry(g, seats[3], 'coyote')?.flags).toEqual([{ code: 'unknown' }]);
	});
});

// Trevor, 2026-10-17: the Buzzard can't cause a death unless the ability it gained can.
describe('gained abilities', () => {
	// Buzzard: the ability of the executee marked Lunch.
	it('offers the Buzzard only with a killing ability from its Lunch', () => {
		const none = scriptGame(['buzzard', 'cardcounter', 'outlaw']);
		expect(causes(none.game, none.seats[2])).not.toContain('buzzard');
		const cardcounter = scriptGame(
			['buzzard', 'cardcounter', 'outlaw'],
			add(1, 'buzzard', 'Lunch')
		);
		expect(causes(cardcounter.game, cardcounter.seats[2])).not.toContain('buzzard');
		const gunfighter = scriptGame(
			['buzzard', 'gunfighter', 'outlaw', 'cardcounter'],
			add(1, 'buzzard', 'Lunch')
		);
		expect(entry(gunfighter.game, gunfighter.seats[2], 'buzzard')).toEqual({
			cause: 'buzzard',
			kind: 'gained-ability',
			gained: 'gunfighter',
			flags: []
		});
		// With the Gunfighter's ability only the Demon dies.
		expect(causes(gunfighter.game, gunfighter.seats[3])).not.toContain('buzzard');
	});

	// Buzzard: an evil executee poisons the Buzzard.
	it('flags a poisoned Buzzard', () => {
		const { game: g, seats } = scriptGame(
			['buzzard', 'gunfighter', 'outlaw'],
			add(1, 'buzzard', 'Lunch'),
			add(0, 'buzzard', 'Poisoned')
		);
		expect(entry(g, seats[2], 'buzzard')?.flags).toEqual([
			{ code: 'impaired', seatIds: [seats[0]] }
		]);
	});

	// Understudy: only once it has the ability.
	it('offers the Understudy once it has a killing Townsfolk’s ability', () => {
		const mad = scriptGame(
			['understudy', 'gunfighter', 'outlaw'],
			add(1, 'understudy', 'Bluffing')
		);
		expect(causes(mad.game, mad.seats[2])).not.toContain('understudy');
		const has = scriptGame(
			['understudy', 'gunfighter', 'outlaw'],
			add(1, 'understudy', 'Has Ability')
		);
		expect(entry(has.game, has.seats[2], 'understudy')?.gained).toBe('gunfighter');
	});

	// Jack of All Trades: the chosen character's ability,
	// marked by its Drunk reminder or by swapping the Jack of All Trades's token.
	it('offers the Jack of All Trades with the ability it chose', () => {
		const idle = scriptGame(['jackofalltrades', 'gunfighter', 'outlaw']);
		expect(causes(idle.game, idle.seats[2])).not.toContain('jackofalltrades');
		const drunk = scriptGame(
			['jackofalltrades', 'gunfighter', 'outlaw'],
			add(1, 'jackofalltrades', 'Drunk')
		);
		expect(entry(drunk.game, drunk.seats[2], 'jackofalltrades')?.gained).toBe('gunfighter');
	});
});

// Land Boss: they cannot die during the day.
describe('a player who cannot die by day', () => {
	it('has every cause but the execution flagged by day, and none at night', () => {
		const g = scriptGame(['landboss', 'gunfighter', 'outlaw']);
		const byDay = validDeathCauses(g.game, g.seats[0], characters, { day: true });
		const flagged = (cause: string) =>
			byDay.find((c) => c.cause === cause)?.flags.map((f) => f.code) ?? [];
		expect(flagged('execution')).toEqual([]);
		expect(flagged('demon')).toEqual(['protected-by-day']);
		expect(byDay.find((c) => c.cause === 'demon')?.flags[0]).toMatchObject({
			source: { characterId: 'landboss', seatId: g.seats[0] }
		});
		const atNight = validDeathCauses(g.game, g.seats[0], characters);
		expect(atNight.every((c) => c.flags.length === 0)).toBe(true);
		// Another player is not covered.
		const other = validDeathCauses(g.game, g.seats[1], characters, { day: true });
		expect(other.every((c) => c.flags.length === 0)).toBe(true);
	});
});
