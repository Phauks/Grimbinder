import { describe, expect, it } from 'vitest';
import type { Chooses } from '#lib/core/data/parts/chooses.ts';
import type { Game } from '#lib/core/model/types.ts';
import { chosenCount } from './chosen-count.ts';

// Trevor, 2026-12-23: "could be any number, or fractional (half rounded up)".
function town(alive: number, dead: number): Pick<Game, 'seating' | 'seats'> {
	const seating = Array.from({ length: alive + dead }, (_, i) => `s${i}`);
	const seats = Object.fromEntries(seating.map((id, i) => [id, { dead: i >= alive }]));
	return { seating, seats } as unknown as Game;
}

describe('chosenCount', () => {
	it.each<[string, Chooses, number | 'any']>([
		['half the alive, up', { who: 'alive', count: 'half' }, 4],
		['half the alive, down', { who: 'alive', count: 'half', rounded: 'down' }, 3],
		['a third of all 9', { who: 'players', count: 'third' }, 3],
		['a quarter of the dead', { who: 'dead', count: 'quarter' }, 1],
		['a number', { who: 'players', count: 5 }, 5],
		['never more than there are', { who: 'dead', count: 5 }, 2],
		['never its own player', { who: 'players', count: 9, notSelf: true }, 8],
		['any number', { who: 'alive', count: 'any' }, 'any']
	])('%s, with 7 alive and 2 dead', (_, chooses, count) => {
		expect(chosenCount(town(7, 2), chooses)).toBe(count);
	});

	it('is none with no one to choose', () => {
		expect(chosenCount(town(5, 0), { who: 'dead', count: 'half' })).toBe(0);
	});
});
