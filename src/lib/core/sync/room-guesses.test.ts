import { describe, expect, it } from 'vitest';
import type { CharacterId } from '#lib/core/data/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import { takeGuess } from './room-guesses.ts';
import {
	gameOver,
	hostView,
	join,
	newRoom,
	playerView,
	publish,
	reopenGame,
	seat,
	setGrimViewers,
	setName,
	townView,
	type RoomState
} from './room.ts';

const SEATS = ['s1', 's2', 's3', 's4', 's5', 's6', 's7'] as SeatId[];
const [S1, S2, S3, S4, , , S7] = SEATS;

function table(now: PublicGameState['now']): PublicGameState {
	return {
		seats: SEATS.map((seatId, i) => ({
			seatId,
			seatNumber: i + 1,
			dead: false,
			...(seatId === S7 ? { traveller: 'panhandler' as CharacterId } : {})
		})),
		now
	};
}
const at = (r: RoomState, kind: 'night' | 'day' | 'town', number: number) =>
	publish(r, 'g1', table({ kind, number }));

/** Ana plays; Mina and Theo watch. */
function room(): RoomState {
	let r = publish(newRoom('hash'), 'g1', table({ kind: 'night', number: 1 }));
	for (const id of ['ana', 'mina', 'theo']) r = setName(join(r, id)!, id, { name: id });
	return seat(r, 'ana', S1);
}
const guess = (r: RoomState, by: string, picks: unknown, lead?: SeatId, gameId = 'g1') =>
	takeGuess(r, by, { gameId, picks, lead });

describe('a spectator’s guess at who is evil', () => {
	it('is told to nobody else until the game is over', () => {
		const before = room();
		const r = guess(before, 'mina', [S2, S3], S3);
		expect(playerView(r, 'mina').guesses).toEqual([
			{ kind: 'night', number: 1, picks: [S2, S3], lead: S3 }
		]);
		// Not even that someone guessed: every other device's view is as it was.
		for (const other of ['ana', 'theo'])
			expect(playerView(r, other)).toEqual(playerView(before, other));
		expect(hostView(r)).toEqual(hostView(before));
		expect(townView(r)).toEqual(townView(before));
	});

	it('is only for someone watching, once the game has begun', () => {
		const r = room();
		expect(guess(r, 'ana', [S2])).toBe(r);
		expect(playerView(r, 'ana').guesses).toBeUndefined();
		expect(guess(r, 'nobody', [S2])).toBe(r);
		const setup = publish(r, 'g1', table({ kind: 'setup' }));
		expect(guess(setup, 'mina', [S2])).toBe(setup);
		expect(playerView(setup, 'mina').guesses).toBeUndefined();
		// Grim view shows them the answers.
		const watching = setGrimViewers(r, ['mina']);
		expect(guess(watching, 'mina', [S2])).toBe(watching);
		expect(playerView(watching, 'mina').guesses).toBeUndefined();
	});

	it('names fewer than half the table, and no Traveller', () => {
		const r = room();
		for (const wrong of [[S1, S2, S3], [S7], ['s9'], [S2, S2], 's2', undefined])
			expect(guess(r, 'mina', wrong)).toBe(r);
		expect(guess(r, 'mina', [S2], undefined, 'another')).toBe(r);
		// A leader who isn't one of the picks is left out.
		expect(playerView(guess(r, 'mina', [S2], S4), 'mina').guesses![0]).not.toHaveProperty('lead');
	});

	it('keeps one for each night and day', () => {
		let r = guess(guess(room(), 'mina', [S2]), 'mina', [S3]);
		r = guess(at(r, 'day', 1), 'mina', [S4]);
		r = guess(at(r, 'town', 1), 'mina', [S2, S4]);
		expect(playerView(r, 'mina').guesses).toEqual([
			{ kind: 'night', number: 1, picks: [S3] },
			{ kind: 'day', number: 1, picks: [S2, S4] }
		]);
	});
});

describe('once the game is over', () => {
	it('everyone sees each last guess, and since when they held it', () => {
		let r = guess(room(), 'mina', [S3]);
		r = guess(at(r, 'day', 1), 'mina', [S2, S3]);
		r = guess(at(r, 'day', 2), 'mina', [S3, S2], S3);
		r = guess(r, 'theo', [S4]);
		r = gameOver(r, 'g1', 'good');
		const mina = { name: 'mina', picks: [S2, S3], lead: S3, since: { kind: 'day', number: 1 } };
		const theo = { name: 'theo', picks: [S4], since: { kind: 'day', number: 2 } };
		expect(hostView(r).guessed).toEqual([mina, theo]);
		expect(playerView(r, 'ana').guessed).toEqual([mina, theo]);
		expect(playerView(r, 'theo').guessed).toEqual([mina, { ...theo, mine: true }]);
		expect(townView(r)).not.toHaveProperty('guessed');
		// Nobody guesses any more.
		expect(playerView(r, 'theo').guesses).toBeUndefined();
		expect(guess(r, 'theo', [S2])).toBe(r);
	});

	it('leaves out an emptied guess and anyone who sat down', () => {
		let r = guess(guess(room(), 'mina', [S3]), 'mina', []);
		r = seat(guess(r, 'theo', [S4]), 'theo', S2);
		r = gameOver(r, 'g1', 'good');
		expect(playerView(r, 'ana').guessed).toBeUndefined();
	});

	it('hides them again when the game runs on, and never shows them in the next game', () => {
		const over = gameOver(guess(room(), 'mina', [S3]), 'g1', 'good');
		const on = reopenGame(over, 'g1');
		expect(playerView(on, 'theo').guessed).toBeUndefined();
		expect(playerView(on, 'mina').guesses).toHaveLength(1);
		const next = publish(over, 'g2', table({ kind: 'day', number: 1 }));
		expect(playerView(next, 'mina').guesses).toEqual([]);
		// The room no longer holds them, as the privacy page says.
		expect(next.guesses).toBeUndefined();
		expect(playerView(gameOver(next, 'g2', 'evil'), 'ana').guessed).toBeUndefined();
	});
});
