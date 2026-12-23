import { describe, expect, it } from 'vitest';
import {
	newGame,
	run,
	testCharacters,
	testContext
} from '#lib/core/model/fixtures.test-support.ts';
import { scenario } from '#lib/core/testing/scenario.ts';
import {
	noPhoneSeats,
	parseSeatRole,
	roleGaps,
	roleKey,
	seatRoles,
	unseenSeats
} from './seat-roles.ts';

describe('the character each phone shows its player', () => {
	it('is the seat’s character, with no alignment when it is the character’s own', () => {
		const { session, ctx, seats } = newGame(3);
		const game = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'chef' },
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'imp' }
		).game;
		expect(seatRoles(game, testCharacters)).toEqual({
			[seats[0]]: { characterId: 'chef' },
			[seats[1]]: { characterId: 'imp' }
		});
	});

	it('tells a player an alignment the Storyteller changed, and a Traveller only theirs', () => {
		const { session, ctx, seats } = newGame(2);
		const game = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'chef', alignment: 'evil' },
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'scapegoat', alignment: 'good' }
		).game;
		expect(seatRoles(game, testCharacters)).toEqual({
			[seats[0]]: { characterId: 'chef', alignment: 'evil' },
			// https://wiki.bloodontheclocktower.com/Travellers: the town knows who a Traveller is.
			[seats[1]]: { alignment: 'good' }
		});
	});

	// https://wiki.bloodontheclocktower.com/Marionette: they think they are good, so their
	// phone must not say they are evil (M22).
	it('never tells the Marionette they are evil', () => {
		const s = scenario(['chef', 'imp', 'empath'])
			.reminder('chef', 'marionette', 'Is The Marionette')
			.do((at) => ({ type: 'SetAlignment', seatId: at.seat('chef'), alignment: 'evil' }));
		expect(seatRoles(s.game, s.characters)[s.seat('chef')]).toEqual({ characterId: 'chef' });
	});

	// https://wiki.bloodontheclocktower.com/Tor: players learn their character and alignment
	// only when they die (M22).
	it('shows the living nothing while the Tor is in play, and the dead their role', () => {
		const s = scenario(['chef', 'imp', 'empath']).rule('tor').dies('empath');
		const roles = seatRoles(s.game, s.characters);
		expect(roles[s.seat('chef')]).toBeUndefined();
		expect(roles[s.seat('empath')]).toEqual({ characterId: 'empath' });
	});

	// https://wiki.bloodontheclocktower.com/Hermit, second example: with the Drunk on the script
	// the Hermit thinks they are a Townsfolk, so with no tile to say which, nothing is sent (M22).
	it('never shows a Hermit-Drunk their Hermit', () => {
		const script = {
			entries: ['hermit', 'drunk', 'chef', 'empath', 'imp'].map((id) => ({
				kind: 'official' as const,
				id
			}))
		};
		const withDrunk = scenario(['hermit', 'imp', 'chef'], { script });
		expect(
			seatRoles(withDrunk.game, withDrunk.characters)[withDrunk.seat('hermit')]
		).toBeUndefined();
		const noDrunk = {
			entries: ['hermit', 'saint', 'chef', 'empath', 'imp'].map((id) => ({
				kind: 'official' as const,
				id
			}))
		};
		const without = scenario(['hermit', 'imp', 'chef'], { script: noDrunk });
		expect(seatRoles(without.game, without.characters)[without.seat('hermit')]).toEqual({
			characterId: 'hermit'
		});
	});

	// https://wiki.bloodontheclocktower.com/Lunatic: the Lunatic is shown a Demon token.
	it('shows what a bag tile showed, never the grimoire character', () => {
		const { session, ctx, seats } = newGame(1, { ctx: testContext() });
		const built = run(session, ctx, {
			type: 'BuildBag',
			tiles: [{ shows: 'imp', grimoire: 'lunatic' }],
			includeTravellers: false
		});
		const tileId = built.game.bag!.order[0];
		const game = run(
			built,
			ctx,
			{ type: 'DrawTile', seatId: seats[0], tileId },
			{ type: 'ConfirmDraw', tileId }
		).game;
		expect(game.seats[seats[0]].characterId).toBe('lunatic');
		expect(seatRoles(game, testCharacters)).toEqual({ [seats[0]]: { characterId: 'imp' } });
	});

	it('leaves out a Traveller whose alignment is not chosen yet', () => {
		const { session, ctx, seats } = newGame(1);
		const game = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[0],
			characterId: 'scapegoat'
		}).game;
		expect(game.seats[seats[0]].alignment).toBeUndefined();
		expect(seatRoles(game, testCharacters)).toEqual({});
	});

	it('leaves out a character shown something else when no tile says what', () => {
		const { session, ctx, seats } = newGame(1);
		const game = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[0],
			characterId: 'lunatic'
		}).game;
		expect(seatRoles(game, testCharacters)).toEqual({});
	});

	it('follows the seat once its character changes after the draw', () => {
		const { session, ctx, seats } = newGame(1);
		const built = run(session, ctx, {
			type: 'BuildBag',
			tiles: [{ shows: 'imp', grimoire: 'lunatic' }],
			includeTravellers: false
		});
		const tileId = built.game.bag!.order[0];
		const game = run(
			built,
			ctx,
			{ type: 'DrawTile', seatId: seats[0], tileId },
			{ type: 'ConfirmDraw', tileId },
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'chef' }
		).game;
		expect(seatRoles(game, testCharacters)).toEqual({ [seats[0]]: { characterId: 'chef' } });
	});
});

describe('roles from a device', () => {
	it('keeps a character, an alignment, or both, and drops anything else', () => {
		expect(parseSeatRole({ characterId: 'chef', extra: 1 })).toEqual({ characterId: 'chef' });
		expect(parseSeatRole({ alignment: 'evil' })).toEqual({ alignment: 'evil' });
		// A game's third team is an alignment too; text that can't be an id is not.
		expect(parseSeatRole({ alignment: 'vampires' })).toEqual({ alignment: 'vampires' });
		expect(parseSeatRole({ alignment: 'not a team!' })).toBeUndefined();
		expect(parseSeatRole({ characterId: 'x'.repeat(81) })).toBeUndefined();
		expect(parseSeatRole('chef')).toBeUndefined();
	});

	it('tells roles apart by character and alignment', () => {
		expect(roleKey({ characterId: 'chef' })).not.toBe(
			roleKey({ characterId: 'chef', alignment: 'evil' })
		);
	});
});

// Trevor, 2026-10-31: showing players their characters says who won't see one.
describe('who won’t see a character when they are shown', () => {
	it('lists seats with no character, a hidden one, no Traveller alignment, or no phone', () => {
		const { session, ctx, seats } = newGame(5);
		const game = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'chef' },
			// https://wiki.bloodontheclocktower.com/Lunatic: never shown the truth.
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'lunatic' },
			// https://wiki.bloodontheclocktower.com/Travellers: the alignment is the secret.
			{ type: 'AssignCharacter', seatId: seats[2], characterId: 'scapegoat' },
			{ type: 'AssignCharacter', seatId: seats[3], characterId: 'imp' }
		).game;
		const phones = new Set([seats[0], seats[1], seats[2], seats[4]]);
		expect(roleGaps(game, testCharacters, phones)).toEqual([
			{ seatId: seats[1], gaps: ['withheld'] },
			{ seatId: seats[2], gaps: ['no-alignment'] },
			{ seatId: seats[3], gaps: ['no-phone'] },
			{ seatId: seats[4], gaps: ['no-character'] }
		]);
	});

	it('gives every reason a seat has, and nothing when all will see theirs', () => {
		const { session, ctx, seats } = newGame(2);
		const game = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[0],
			characterId: 'chef'
		}).game;
		expect(roleGaps(game, testCharacters, new Set([seats[0]]))).toEqual([
			{ seatId: seats[1], gaps: ['no-character', 'no-phone'] }
		]);
		expect(roleGaps(game, testCharacters, new Set(seats)).map((g) => g.gaps)).toEqual([
			['no-character']
		]);
	});
});

describe('who sees their character on the Storyteller’s device', () => {
	it('is every seat with a character to show and no phone, in seat order', () => {
		const { session, ctx, seats } = newGame(4);
		const game = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'chef' },
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'imp' },
			// https://wiki.bloodontheclocktower.com/Travellers: no alignment chosen, nothing to show.
			{ type: 'AssignCharacter', seatId: seats[2], characterId: 'scapegoat' }
		).game;
		expect(noPhoneSeats(game, testCharacters, new Set([seats[1]]))).toEqual([seats[0]]);
		expect(noPhoneSeats(game, testCharacters, new Set())).toEqual([seats[0], seats[1]]);
		expect(noPhoneSeats(game, testCharacters, new Set(seats))).toEqual([]);
	});
});

describe('who has yet to look at the character on their phone', () => {
	it('is every seat with a phone and a character to show that the room says is unseen', () => {
		const { session, ctx, seats } = newGame(4);
		const game = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'chef' },
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'imp' },
			{ type: 'AssignCharacter', seatId: seats[2], characterId: 'monk' }
		).game;
		const phones = new Set([seats[0], seats[1], seats[3]]);
		expect(unseenSeats(game, testCharacters, phones, [])).toEqual([seats[0], seats[1]]);
		expect(unseenSeats(game, testCharacters, phones, [seats[0]])).toEqual([seats[1]]);
		expect(unseenSeats(game, testCharacters, phones, [seats[0], seats[1]])).toEqual([]);
	});
});
