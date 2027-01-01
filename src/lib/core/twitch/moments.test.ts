import { describe, expect, it } from 'vitest';
import type { StreamGame } from '../stream/stream-protocol.ts';
import { momentsBetween } from './moments.ts';

const game = (more: Partial<StreamGame> = {}, dead: string[] = []): StreamGame => ({
	type: 'stream-game',
	seats: ['a', 'b'].map((seatId, i) => ({ seatId, number: i + 1, dead: dead.includes(seatId) })),
	now: { kind: 'night', number: 1 },
	...more
});

describe('the moments of a game', () => {
	it('are a new night or day, a death and a vote', () => {
		const night = game();
		const day = game({ now: { kind: 'day', number: 1 } }, ['b']);
		const b = { seatId: 'b', number: 2, dead: true };
		expect(momentsBetween(night, day)).toEqual([
			{ kind: 'phase', now: { kind: 'day', number: 1 } },
			{ kind: 'death', seat: b }
		]);
		const vote = { ...day, vote: { nominee: 'b' } };
		expect(momentsBetween(day, vote)).toEqual([{ kind: 'vote', seat: b }]);
	});

	it('are none on first hearing of the game, or when only the town gathers', () => {
		const day = game({ now: { kind: 'day', number: 1 } }, ['b']);
		const town = game({ now: { kind: 'town', number: 1 } }, ['b']);
		expect(momentsBetween(undefined, day)).toEqual([]);
		expect(momentsBetween(day, town)).toEqual([]);
		expect(momentsBetween(town, day)).toEqual([]);
		// Someone brought back to life, or a vote that ends, is nothing to mark.
		expect(momentsBetween({ ...day, vote: { nominee: 'b' } }, game({ now: day.now }))).toEqual([]);
	});
});
