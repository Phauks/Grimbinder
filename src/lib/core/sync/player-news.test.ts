import { describe, expect, it } from 'vitest';
import { playerNews, type PlayerFacts } from './player-news.ts';

const seat = (n: number, dead = false, playerName?: string) => ({
	seatId: `s${n}`,
	seatNumber: n,
	dead,
	...(playerName ? { playerName } : {})
});
const facts = (change: Partial<PlayerFacts> = {}): PlayerFacts => ({
	gameId: 'g1',
	phase: { kind: 'day', number: 2 },
	seats: [seat(1, false, 'Ana'), seat(2)],
	running: false,
	...change
});

describe('playerNews', () => {
	it('says nothing on the first word from a room', () => {
		expect(playerNews(undefined, facts({ seats: [seat(1, true)], running: true }))).toEqual([]);
	});

	it('says nothing when nothing changed', () => {
		expect(playerNews(facts(), facts())).toEqual([]);
	});

	it('says who died and who is alive again', () => {
		expect(
			playerNews(facts({ seats: [seat(1, false, 'Ana'), seat(2, true)] }), {
				...facts({ seats: [seat(1, true, 'Ana'), seat(2)] })
			})
		).toEqual([
			{ kind: 'died', seatId: 's1', seatNumber: 1, playerName: 'Ana' },
			{ kind: 'alive', seatId: 's2', seatNumber: 2 }
		]);
	});

	it('leaves out a seat that just appeared', () => {
		expect(playerNews(facts(), facts({ seats: [...facts().seats, seat(3, true)] }))).toEqual([]);
	});

	it('says the next night or day, before who died', () => {
		const news = playerNews(facts({ phase: { kind: 'night', number: 2 } }), {
			...facts({ phase: { kind: 'day', number: 2 }, seats: [seat(1, true, 'Ana'), seat(2)] })
		});
		expect(news.map((n) => n.kind)).toEqual(['phase', 'died']);
	});

	it('says the timer starting, not stopping', () => {
		expect(playerNews(facts(), facts({ running: true }))).toEqual([{ kind: 'timer' }]);
		expect(playerNews(facts({ running: true }), facts())).toEqual([]);
	});

	it('starts afresh with a new game, where everyone is alive again', () => {
		expect(
			playerNews(
				facts({ seats: [seat(1, true, 'Ana'), seat(2)] }),
				facts({ gameId: 'g2', phase: { kind: 'setup' } })
			)
		).toEqual([]);
	});
});
