import { describe, expect, it } from 'vitest';
import type { PlayerStat } from '#lib/core/model/player-stats.ts';
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import type { PublicSeat } from '#lib/core/sync/public-projection.ts';
import { townStats } from './seat-stats.ts';

const stat = (id: string, seen: PlayerStat['seen']): PlayerStat => ({
	...{ id, name: id, icon: '⭐', start: 3, most: 9 },
	...{ seen, atZero: 'nothing' }
});
const script = {
	meta: {
		id: '_meta',
		game: { ...MAIN_GAME, playerStats: [stat('lives', 'everyone'), stat('money', 'player')] }
	}
} as unknown as Parameters<typeof townStats>[1]['script'];
const seats = [
	{ seatId: 'a', stats: { lives: 2 } },
	{ seatId: 'b', stats: { lives: 0 } }
] as unknown as PublicSeat[];
const values = (shown: ReturnType<typeof townStats>['shown']) =>
	shown.map((seat) => Object.fromEntries(seat.map((s) => [s.id, s.value])));

describe('the stats on a player’s grim', () => {
	it('has everyone’s public numbers, and the player’s own on their seat alone', () => {
		const town = townStats(seats, { script, mine: 'a', own: { money: 7 }, rootFont: 16 });
		expect(values(town.shown)).toEqual([{ lives: 2, money: 7 }, { lives: 0 }]);
		// Every seat keeps the room of the fullest, so the ring stays even.
		expect(town.room.count).toBe(2);
	});

	it('has only the public numbers on a device with no seat', () => {
		const town = townStats(seats, { script, rootFont: 16 });
		expect(values(town.shown)).toEqual([{ lives: 2 }, { lives: 0 }]);
		expect(town.room.count).toBe(1);
	});
});
