/**
 * Reminders that say a player changed character or alignment (`becomes` in a character's
 * rules): the Right Hand takes over the dead Demon
 * (Right Hand), the player who said the Tempter's
 * word turns evil that night, and the Snake
 * Charmer swaps characters and alignments with the Demon it chose
 * (Rattlesnake Handler). The board offers the change; these pin
 * what it offers, and when it offers none.
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import { parseCharacter } from '#lib/core/data/parse.ts';
import { testGameRules } from '#lib/core/testing/game-data.ts';
import type { CharacterRules } from '#lib/core/data/character-rules.ts';
import { Issues } from '#lib/core/data/validate.ts';
import type { CharacterId } from '#lib/core/data/types.ts';
import {
	castGame,
	newGame,
	run,
	testCharacters as characters,
	testContext
} from '#lib/core/model/fixtures.test-support.ts';
import {
	becomesOffer,
	changeableSeats,
	characterChanger,
	minionsLeft,
	neighbourAlignments,
	swappableSeats
} from './becomes.ts';

const isTheDemon = { characterId: 'righthand', label: 'Is The Beast' };
const turnsEvil = { characterId: 'tempter', label: 'Turns Evil' };
const charmed = { characterId: 'rattlesnakehandler', label: 'Poisoned' };
const dead =
	(i: number) =>
	(s: string[]): Command => ({ type: 'SetDead', seatId: s[i], dead: true, cause: 'execution' });

interface Scenario {
	cast: CharacterId[];
	steps?: ((s: string[]) => Command)[];
	carrier: number;
	/** The seat that changes, when not the carrier. */
	changes?: number;
	expected: object;
}

type BecomesInto = NonNullable<CharacterRules['becomes']>['into'];

/** For each kind of change, a game where the token has something to change. */
const SCENARIOS: Record<
	Exclude<BecomesInto, 'carrier-character'>,
	(id: CharacterId) => Scenario
> = {
	// The Demon dies and the character's player becomes it.
	demon: (id) => ({
		cast: ['cardcounter', 'pianoplayer', 'deputy', id, 'outlaw'],
		steps: [dead(4)],
		carrier: 3,
		expected: { into: 'demon', characterId: 'outlaw' }
	}),
	// A good player turns evil.
	evil: (id) => ({
		cast: ['cardcounter', 'pianoplayer', id, 'outlaw'],
		carrier: 0,
		expected: { into: 'evil', characterId: 'cardcounter' }
	}),
	// The Demon swaps with the character's player.
	swap: (id) => ({ cast: [id, 'cardcounter', 'outlaw'], carrier: 2, expected: { into: 'swap' } }),
	// The character's good player takes an evil carrier's alignment.
	'carrier-alignment': (id) => ({
		cast: [id, 'cardcounter', 'outlaw'],
		carrier: 2,
		changes: 0,
		expected: { into: 'alignment', characterId: id, alignment: 'evil' }
	})
};

/**
 * `carrier-character` is offered when the carrier dies, not when a token moves: its tests are in
 * the game that has one (`bar-the-doors.tests.json`, the Heir).
 */
const BECOMES = [...testGameRules()].flatMap(([id, r]) =>
	r.becomes && r.becomes.into !== 'carrier-character'
		? [{ id, ...r.becomes, into: r.becomes.into }]
		: []
);

describe('every becomes rule offers its change, at its moment only', () => {
	it('covers the characters whose ability changes a player', () => {
		expect(BECOMES.map((b) => b.id).sort()).toEqual([
			'blindloyalty',
			'rattlesnakehandler',
			'righthand',
			'tempter',
			'turncoat'
		]);
	});

	it.each(BECOMES)('$id: $token', ({ id, token, into, when: removed }) => {
		const when = removed ?? ('placed' as const);
		const { cast, steps = [], carrier, changes = carrier, expected } = SCENARIOS[into](id);
		const { session, seats } = castGame(cast, ...steps);
		const reminder = { characterId: id, label: token };
		const other = when === 'placed' ? ('removed' as const) : ('placed' as const);
		const offer = becomesOffer(session.game, seats[carrier], reminder, characters, when);
		expect(offer).toMatchObject({ ...expected, seatId: seats[changes] });
		expect(becomesOffer(session.game, seats[carrier], reminder, characters, other)).toBeUndefined();
	});
});

describe('becomesOffer: Right Hand', () => {
	const demonOf = (cast: CharacterId[], seat: number, ...deaths: number[]) => {
		const { session, seats } = castGame(cast, ...deaths.map(dead));
		const offer = becomesOffer(session.game, seats[seat], isTheDemon, characters);
		return offer?.into === 'demon' ? offer.characterId : offer;
	};

	it('offers the Right Hand the Demon who just died', () => {
		// Five alive, the Outlaw executed: she becomes the Outlaw.
		expect(
			demonOf(['cardcounter', 'pianoplayer', 'deputy', 'saloonowner', 'righthand', 'outlaw'], 4, 5)
		).toBe('outlaw');
	});

	it('prefers a dead Demon to a living one', () => {
		expect(
			demonOf(['cardcounter', 'pianoplayer', 'righthand', 'outlaw', 'plaguerider'], 2, 4)
		).toBe('plaguerider');
	});

	it('offers the Demon in play when none is dead yet', () => {
		expect(demonOf(['cardcounter', 'pianoplayer', 'righthand', 'outlaw'], 2)).toBe('outlaw');
	});

	it('offers nothing for other reminders, a Demon already, or no Demon on the board', () => {
		const { session, seats } = castGame(['cardcounter', 'pianoplayer', 'righthand', 'outlaw']);
		const game = session.game;
		const poisoned = { characterId: 'apothecary', label: 'Poisoned' };
		expect(becomesOffer(game, seats[2], poisoned, characters)).toBeUndefined();
		expect(becomesOffer(game, seats[3], isTheDemon, characters)).toBeUndefined();
		expect(demonOf(['cardcounter', 'pianoplayer', 'righthand'], 2)).toBeUndefined();
	});
});

describe('becomesOffer: Tempter', () => {
	it('offers to make the player evil when Turns Evil comes off, not when it goes on', () => {
		const { session, seats } = castGame(['cardcounter', 'pianoplayer', 'tempter', 'outlaw']);
		const game = session.game;
		expect(becomesOffer(game, seats[1], turnsEvil, characters, 'removed')).toEqual({
			into: 'evil',
			seatId: seats[1],
			characterId: 'pianoplayer'
		});
		expect(becomesOffer(game, seats[1], turnsEvil, characters)).toBeUndefined();
	});

	it('offers nothing to a player already evil', () => {
		const { session, seats } = castGame(
			['cardcounter', 'pianoplayer', 'tempter', 'outlaw'],
			(s) => ({
				type: 'SetAlignment',
				seatId: s[1],
				alignment: 'evil'
			})
		);
		expect(becomesOffer(session.game, seats[1], turnsEvil, characters, 'removed')).toBeUndefined();
	});
});

describe('becomesOffer: Rattlesnake Handler', () => {
	it('offers the Demon it chose a swap with the Rattlesnake Handler', () => {
		const { session, seats } = castGame(['rattlesnakehandler', 'cardcounter', 'outlaw']);
		expect(becomesOffer(session.game, seats[2], charmed, characters)).toEqual({
			into: 'swap',
			seatId: seats[2],
			withSeatId: seats[0]
		});
	});

	it('offers nothing on a player who is not the Demon, so after the swap it just poisons', () => {
		const { session, seats, ctx } = castGame(['rattlesnakehandler', 'cardcounter', 'outlaw']);
		expect(becomesOffer(session.game, seats[1], charmed, characters)).toBeUndefined();
		const swapped = run(session, ctx, {
			type: 'SwapCharacters',
			seatId: seats[2],
			withSeatId: seats[0]
		});
		expect(becomesOffer(swapped.game, seats[2], charmed, characters)).toBeUndefined();
	});

	it('swaps characters and alignments', () => {
		const { session, seats, ctx } = castGame(['rattlesnakehandler', 'cardcounter', 'outlaw']);
		const { game } = run(session, ctx, {
			type: 'SwapCharacters',
			seatId: seats[2],
			withSeatId: seats[0]
		});
		expect(game.seats[seats[0]]).toMatchObject({ characterId: 'outlaw', alignment: 'evil' });
		expect(game.seats[seats[2]]).toMatchObject({
			characterId: 'rattlesnakehandler',
			alignment: 'good'
		});
	});
});

// A character whose night step changes a chosen player's character (`changesCharacter`):
// Rainmaker (on the 3rd night, a player becomes an evil
// Demon of its choice), Taxidermist (each night*, a player
// becomes a not-in-play character) and Pony Express Rider (once
// per game, the Runaway Heiress, if chosen, becomes a not-in-play Townsfolk).
describe('a character that changes a chosen player (changesCharacter)', () => {
	const remind =
		(i: number, characterId: string, label: string) =>
		(s: string[]): Command => ({
			type: 'AddReminder',
			seatId: s[i],
			reminder: { characterId, label }
		});

	it('is the Rainmaker, the Taxidermist and the Pony Express Rider', () => {
		const changers = [...testGameRules()].filter(([, r]) => r.changesCharacter).map(([id]) => id);
		expect(changers.sort()).toEqual([
			'patsy',
			'ponyexpressrider',
			'rainmaker',
			'recruiter',
			'tailor',
			'taxidermist',
			'traindispatcher',
			'trickster',
			'wagonmaster'
		]);
	});

	it('asks on the night its token is on its own living player', () => {
		const { session, seats } = castGame(
			['rainmaker', 'cardcounter', 'pianoplayer'],
			remind(0, 'rainmaker', 'Night 3')
		);
		expect(characterChanger(session.game, 'rainmaker', characters)).toBe(seats[0]);
	});

	it('does not ask before its night, or once its player is dead', () => {
		const early = castGame(
			['rainmaker', 'cardcounter', 'pianoplayer'],
			remind(0, 'rainmaker', 'Night 2')
		);
		expect(characterChanger(early.session.game, 'rainmaker', characters)).toBeUndefined();
		const gone = castGame(
			['rainmaker', 'cardcounter', 'pianoplayer'],
			remind(0, 'rainmaker', 'Night 3'),
			dead(0)
		);
		expect(characterChanger(gone.session.game, 'rainmaker', characters)).toBeUndefined();
	});

	it('the chosen player becomes the Demon, evil', () => {
		const { session, seats, ctx } = castGame(
			['rainmaker', 'cardcounter', 'pianoplayer'],
			remind(0, 'rainmaker', 'Night 3')
		);
		const { game } = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[1],
			characterId: 'plaguerider',
			alignment: 'evil'
		});
		expect(game.seats[seats[1]]).toMatchObject({ characterId: 'plaguerider', alignment: 'evil' });
	});

	it('asks each night for a living Taxidermist, who may change anyone', () => {
		const { session, seats } = castGame(['taxidermist', 'cardcounter', 'pianoplayer', 'outlaw']);
		expect(characterChanger(session.game, 'taxidermist', characters)).toBe(seats[0]);
		expect(changeableSeats(session.game, 'taxidermist', characters)).toEqual(seats);
		expect(testGameRules().get('taxidermist')?.changesCharacter).toMatchObject({ notInPlay: true });
	});

	// Taxidermist (Tips): changing a Traveller is an optional
	// rule the Storyteller may allow, so the Taxidermist skips Travellers unless the game turns it on.
	it('skips Travellers, unless the game plays the Taxidermist optional rule', () => {
		const cast: CharacterId[] = [
			'taxidermist',
			'cardcounter',
			'pianoplayer',
			'outlaw',
			'quickdraw'
		];
		const off = castGame(cast);
		expect(changeableSeats(off.session.game, 'taxidermist', characters)).toEqual(
			off.seats.slice(0, 4)
		);
		const on = castGame(cast, () => ({
			type: 'SetOptionalRule',
			characterId: 'taxidermist',
			on: true
		}));
		expect(changeableSeats(on.session.game, 'taxidermist', characters)).toEqual(on.seats);
	});

	it('asks the Pony Express Rider only while a Runaway Heiress is in play and before its No Ability', () => {
		const none = castGame(['ponyexpressrider', 'cardcounter', 'pianoplayer']);
		expect(characterChanger(none.session.game, 'ponyexpressrider', characters)).toBeUndefined();
		const { session, seats } = castGame(['ponyexpressrider', 'runawayheiress', 'pianoplayer']);
		expect(characterChanger(session.game, 'ponyexpressrider', characters)).toBe(seats[0]);
		expect(changeableSeats(session.game, 'ponyexpressrider', characters)).toEqual([seats[1]]);
		const used = castGame(
			['ponyexpressrider', 'runawayheiress', 'pianoplayer'],
			remind(0, 'ponyexpressrider', 'No Ability')
		);
		expect(characterChanger(used.session.game, 'ponyexpressrider', characters)).toBeUndefined();
	});

	// Tailor: if it died today or tonight, each Minion and
	// Demon player may become another character of their own type.
	it('asks for the dead Tailor, and changes only the Minions and Demon', () => {
		const { session, seats } = castGame(['tailor', 'cardcounter', 'apothecary', 'outlaw'], dead(0));
		expect(characterChanger(session.game, 'tailor', characters)).toBe(seats[0]);
		expect(changeableSeats(session.game, 'tailor', characters)).toEqual(seats.slice(2));
		const none = castGame(['tailor', 'cardcounter', 'pianoplayer'], dead(0));
		expect(characterChanger(none.session.game, 'tailor', characters)).toBeUndefined();
	});

	// Train Dispatcher: once per game it chooses which Minions or
	// which Demon are in play; the evil players keep their type, and No Ability marks it used.
	it('asks the living Train Dispatcher to change the Minions or Demon, until No Ability', () => {
		const { session, seats } = castGame(['traindispatcher', 'cardcounter', 'apothecary', 'outlaw']);
		expect(characterChanger(session.game, 'traindispatcher', characters)).toBe(seats[0]);
		expect(changeableSeats(session.game, 'traindispatcher', characters)).toEqual(seats.slice(2));
		const used = castGame(
			['traindispatcher', 'cardcounter', 'apothecary', 'outlaw'],
			remind(0, 'traindispatcher', 'No Ability')
		);
		expect(characterChanger(used.session.game, 'traindispatcher', characters)).toBeUndefined();
	});

	// Recruiter: no Minions are dealt; on the first night the
	// Recruiter makes players into evil Minions, one at a time, up to the usual number.
	it('asks the Recruiter on the first night only, until the usual Minions are in play', () => {
		// 7 players usually have one Minion.
		const cast = [
			'recruiter',
			'cardcounter',
			'pianoplayer',
			'deputy',
			'hiredhand',
			'folkhero',
			'saloonowner'
		];
		const { session, seats } = castGame(cast);
		expect(minionsLeft(session.game, characters)).toBe(1);
		expect(characterChanger(session.game, 'recruiter', characters)).toBe(seats[0]);
		expect(changeableSeats(session.game, 'recruiter', characters)).toEqual(seats.slice(1));
		const later = { ...session.game, pastDays: [session.game.today] };
		expect(characterChanger(later, 'recruiter', characters)).toBeUndefined();
		const full = castGame([
			'recruiter',
			'apothecary',
			'pianoplayer',
			'deputy',
			'hiredhand',
			'folkhero',
			'saloonowner'
		]);
		expect(minionsLeft(full.session.game, characters)).toBe(0);
		expect(characterChanger(full.session.game, 'recruiter', characters)).toBeUndefined();
	});

	// A homebrew Minion that turns a chosen player into an Outsider each night: its rules block
	// alone gives it the step; without it, there is none.
	it('works for a custom character through its rules block', () => {
		const tailor = {
			id: 'tailor',
			name: 'Tailor',
			team: 'minion',
			ability: 'Each night*, choose a player: they become a not-in-play Outsider.',
			rules: { changesCharacter: { types: ['outsider'], notInPlay: true } }
		};
		const issues = new Issues();
		const character = parseCharacter(tailor, '[0]', issues, {
			scriptFields: true
		});
		expect(issues.list).toEqual([]);
		const all = new Map([...characters, [character!.id, character!]]);
		const created = newGame(3, { ctx: testContext({ characters: all }) });
		const session = run(
			created.session,
			created.ctx,
			...['tailor', 'cardcounter', 'pianoplayer'].map((characterId, i): Command => ({
				type: 'AssignCharacter',
				seatId: created.seats[i],
				characterId
			}))
		);
		expect(characterChanger(session.game, 'tailor', all)).toBe(created.seats[0]);
		const plain = new Map([...characters, [character!.id, { ...character!, rules: undefined }]]);
		expect(characterChanger(session.game, 'tailor', plain)).toBeUndefined();
	});
});

// Dentist: if the Dentist died today or tonight, the Demon
// may choose 2 players (not another Demon) to swap characters; alignments stay.
describe('a character whose step swaps two players (swapsCharacters)', () => {
	it('is the Dentist', () => {
		const swappers = [...testGameRules()].filter(([, r]) => r.swapsCharacters).map(([id]) => id);
		expect(swappers).toEqual(['dentist']);
	});

	it('offers every player, a Demon only to swap itself, not another Demon', () => {
		const { session, seats } = castGame([
			'dentist',
			'cardcounter',
			'pianoplayer',
			'outlaw',
			'rattlesnake'
		]);
		expect(swappableSeats(session.game, 'dentist', characters)).toEqual(seats);
		expect(swappableSeats(session.game, 'dentist', characters, seats[3])).toEqual(
			seats.slice(0, 3)
		);
		expect(swappableSeats(session.game, 'dentist', characters, seats[1])).toEqual([
			seats[0],
			seats[2],
			seats[3],
			seats[4]
		]);
		expect(swappableSeats(session.game, 'cardcounter', characters)).toEqual([]);
	});

	it('swaps characters and keeps alignments', () => {
		const { session, seats, ctx } = castGame(['dentist', 'cardcounter', 'apothecary']);
		const { game } = run(session, ctx, {
			type: 'SwapCharacters',
			seatId: seats[1],
			withSeatId: seats[2],
			keepAlignments: true
		});
		expect(game.seats[seats[1]]).toMatchObject({ characterId: 'apothecary', alignment: 'good' });
		expect(game.seats[seats[2]]).toMatchObject({ characterId: 'cardcounter', alignment: 'evil' });
	});
});

// Turncoat and Blind Loyalty: the
// Turncoat becomes the alignment of the first player to choose it; the Blind Loyalty, of the friend it chose.
describe("becomesOffer: the Turncoat and the Blind Loyalty take the carrier's alignment", () => {
	it('offers nothing when the alignments already match', () => {
		const { session, seats } = castGame(['turncoat', 'cardcounter', 'outlaw']);
		const drunk = { characterId: 'turncoat', label: 'Drunk' };
		expect(becomesOffer(session.game, seats[1], drunk, characters)).toBeUndefined();
	});

	it('turns an evil Blind Loyalty good when its friend is good', () => {
		const { session, seats, ctx } = castGame(['blindloyalty', 'cardcounter', 'outlaw']);
		const evil = run(session, ctx, { type: 'SetAlignment', seatId: seats[0], alignment: 'evil' });
		const friend = { characterId: 'blindloyalty', label: 'Friend' };
		expect(becomesOffer(evil.game, seats[1], friend, characters)).toMatchObject({
			into: 'alignment',
			seatId: seats[0],
			alignment: 'good'
		});
	});

	it('offers nothing while the Turncoat is drunk, but the Blind Loyalty changes even if drunk', () => {
		const turncoat = castGame(['turncoat', 'cardcounter', 'outlaw', 'apothecary']);
		const poisoned = run(turncoat.session, turncoat.ctx, {
			type: 'AddReminder',
			seatId: turncoat.seats[0],
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		});
		const drunk = { characterId: 'turncoat', label: 'Drunk' };
		expect(becomesOffer(poisoned.game, turncoat.seats[2], drunk, characters)).toBeUndefined();

		const blindloyalty = castGame(['blindloyalty', 'cardcounter', 'outlaw', 'apothecary']);
		const poisonedOgre = run(blindloyalty.session, blindloyalty.ctx, {
			type: 'AddReminder',
			seatId: blindloyalty.seats[0],
			reminder: { characterId: 'apothecary', label: 'Poisoned' }
		});
		const friend = { characterId: 'blindloyalty', label: 'Friend' };
		expect(
			becomesOffer(poisonedOgre.game, blindloyalty.seats[2], friend, characters)
		).toMatchObject({
			into: 'alignment',
			seatId: blindloyalty.seats[0],
			alignment: 'evil'
		});
	});
});

// Tent Revivalist: each night it becomes the alignment of an
// alive neighbour; when they differ, either.
describe("the Tent Revivalist takes a living neighbour's alignment (takesNeighbourAlignment)", () => {
	it('is the Tent Revivalist', () => {
		const takers = [...testGameRules()].filter(([, r]) => r.takesNeighbourAlignment);
		expect(takers.map(([id]) => id)).toEqual(['tentrevivalist']);
	});

	it('offers both when the neighbours differ, one when they agree, skipping the dead', () => {
		const mixed = castGame(['outlaw', 'tentrevivalist', 'cardcounter', 'pianoplayer']);
		expect(neighbourAlignments(mixed.session.game, 'tentrevivalist', characters)).toEqual({
			seatId: mixed.seats[1],
			alignments: ['evil', 'good']
		});
		const good = castGame(['outlaw', 'tentrevivalist', 'cardcounter', 'pianoplayer'], dead(0));
		expect(
			neighbourAlignments(good.session.game, 'tentrevivalist', characters)?.alignments
		).toEqual(['good']);
		const gone = castGame(['outlaw', 'tentrevivalist', 'cardcounter'], dead(1));
		expect(neighbourAlignments(gone.session.game, 'tentrevivalist', characters)).toBeUndefined();
	});
});
