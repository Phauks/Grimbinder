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
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'cardcounter' },
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'outlaw' }
		).game;
		expect(seatRoles(game, testCharacters)).toEqual({
			[seats[0]]: { characterId: 'cardcounter' },
			[seats[1]]: { characterId: 'outlaw' }
		});
	});

	it('tells a player an alignment the Storyteller changed, and a Traveller only theirs', () => {
		const { session, ctx, seats } = newGame(2);
		const game = run(
			session,
			ctx,
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'cardcounter', alignment: 'evil' },
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'fallguy', alignment: 'good' }
		).game;
		expect(seatRoles(game, testCharacters)).toEqual({
			[seats[0]]: { characterId: 'cardcounter', alignment: 'evil' },
			// Travellers: the town knows who a Traveller is.
			[seats[1]]: { alignment: 'good' }
		});
	});

	// Patsy: they think they are good, so their
	// phone must not say they are evil (M22).
	it('never tells the Patsy they are evil', () => {
		const s = scenario(['cardcounter', 'outlaw', 'pianoplayer'])
			.reminder('cardcounter', 'patsy', 'Is The Patsy')
			.do((at) => ({ type: 'SetAlignment', seatId: at.seat('cardcounter'), alignment: 'evil' }));
		expect(seatRoles(s.game, s.characters)[s.seat('cardcounter')]).toEqual({
			characterId: 'cardcounter'
		});
	});

	// Blank Cards: players learn their character and alignment
	// only when they die (M22).
	it('shows the living nothing while the Blank Cards is in play, and the dead their role', () => {
		const s = scenario(['cardcounter', 'outlaw', 'pianoplayer'])
			.rule('blankcards')
			.dies('pianoplayer');
		const roles = seatRoles(s.game, s.characters);
		expect(roles[s.seat('cardcounter')]).toBeUndefined();
		expect(roles[s.seat('pianoplayer')]).toEqual({ characterId: 'pianoplayer' });
	});

	// Mountain Man, second example: with the Drunk on the script
	// the Mountain Man thinks they are a Townsfolk, so with no tile to say which, nothing is sent (M22).
	it('never shows a Mountain Man-Drunk their Mountain Man', () => {
		const script = {
			entries: ['mountainman', 'impostor', 'cardcounter', 'pianoplayer', 'outlaw'].map((id) => ({
				kind: 'official' as const,
				id
			}))
		};
		const withDrunk = scenario(['mountainman', 'outlaw', 'cardcounter'], { script });
		expect(
			seatRoles(withDrunk.game, withDrunk.characters)[withDrunk.seat('mountainman')]
		).toBeUndefined();
		const noDrunk = {
			entries: ['mountainman', 'folkhero', 'cardcounter', 'pianoplayer', 'outlaw'].map((id) => ({
				kind: 'official' as const,
				id
			}))
		};
		const without = scenario(['mountainman', 'outlaw', 'cardcounter'], { script: noDrunk });
		expect(seatRoles(without.game, without.characters)[without.seat('mountainman')]).toEqual({
			characterId: 'mountainman'
		});
	});

	// Pretender: the Pretender is shown a Demon token.
	it('shows what a bag tile showed, never the grimoire character', () => {
		const { session, ctx, seats } = newGame(1, { ctx: testContext() });
		const built = run(session, ctx, {
			type: 'BuildBag',
			tiles: [{ shows: 'outlaw', grimoire: 'pretender' }],
			includeTravellers: false
		});
		const tileId = built.game.bag!.order[0];
		const game = run(
			built,
			ctx,
			{ type: 'DrawTile', seatId: seats[0], tileId },
			{ type: 'ConfirmDraw', tileId }
		).game;
		expect(game.seats[seats[0]].characterId).toBe('pretender');
		expect(seatRoles(game, testCharacters)).toEqual({ [seats[0]]: { characterId: 'outlaw' } });
	});

	it('leaves out a Traveller whose alignment is not chosen yet', () => {
		const { session, ctx, seats } = newGame(1);
		const game = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[0],
			characterId: 'fallguy'
		}).game;
		expect(game.seats[seats[0]].alignment).toBeUndefined();
		expect(seatRoles(game, testCharacters)).toEqual({});
	});

	it('leaves out a character shown something else when no tile says what', () => {
		const { session, ctx, seats } = newGame(1);
		const game = run(session, ctx, {
			type: 'AssignCharacter',
			seatId: seats[0],
			characterId: 'pretender'
		}).game;
		expect(seatRoles(game, testCharacters)).toEqual({});
	});

	it('follows the seat once its character changes after the draw', () => {
		const { session, ctx, seats } = newGame(1);
		const built = run(session, ctx, {
			type: 'BuildBag',
			tiles: [{ shows: 'outlaw', grimoire: 'pretender' }],
			includeTravellers: false
		});
		const tileId = built.game.bag!.order[0];
		const game = run(
			built,
			ctx,
			{ type: 'DrawTile', seatId: seats[0], tileId },
			{ type: 'ConfirmDraw', tileId },
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'cardcounter' }
		).game;
		expect(seatRoles(game, testCharacters)).toEqual({ [seats[0]]: { characterId: 'cardcounter' } });
	});
});

describe('roles from a device', () => {
	it('keeps a character, an alignment, or both, and drops anything else', () => {
		expect(parseSeatRole({ characterId: 'cardcounter', extra: 1 })).toEqual({
			characterId: 'cardcounter'
		});
		expect(parseSeatRole({ alignment: 'evil' })).toEqual({ alignment: 'evil' });
		// A game's third team is an alignment too; text that can't be an id is not.
		expect(parseSeatRole({ alignment: 'vampires' })).toEqual({ alignment: 'vampires' });
		expect(parseSeatRole({ alignment: 'not a team!' })).toBeUndefined();
		expect(parseSeatRole({ characterId: 'x'.repeat(81) })).toBeUndefined();
		expect(parseSeatRole('cardcounter')).toBeUndefined();
	});

	it('tells roles apart by character and alignment', () => {
		expect(roleKey({ characterId: 'cardcounter' })).not.toBe(
			roleKey({ characterId: 'cardcounter', alignment: 'evil' })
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
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'cardcounter' },
			// Pretender: never shown the truth.
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'pretender' },
			// Travellers: the alignment is the secret.
			{ type: 'AssignCharacter', seatId: seats[2], characterId: 'fallguy' },
			{ type: 'AssignCharacter', seatId: seats[3], characterId: 'outlaw' }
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
			characterId: 'cardcounter'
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
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'cardcounter' },
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'outlaw' },
			// Travellers: no alignment chosen, nothing to show.
			{ type: 'AssignCharacter', seatId: seats[2], characterId: 'fallguy' }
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
			{ type: 'AssignCharacter', seatId: seats[0], characterId: 'cardcounter' },
			{ type: 'AssignCharacter', seatId: seats[1], characterId: 'outlaw' },
			{ type: 'AssignCharacter', seatId: seats[2], characterId: 'deputy' }
		).game;
		const phones = new Set([seats[0], seats[1], seats[3]]);
		expect(unseenSeats(game, testCharacters, phones, [])).toEqual([seats[0], seats[1]]);
		expect(unseenSeats(game, testCharacters, phones, [seats[0]])).toEqual([seats[1]]);
		expect(unseenSeats(game, testCharacters, phones, [seats[0], seats[1]])).toEqual([]);
	});
});
