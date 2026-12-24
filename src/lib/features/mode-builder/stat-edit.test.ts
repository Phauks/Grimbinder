import { describe, expect, it } from 'vitest';
import type { PlayerStat } from '#lib/core/model/player-stats.ts';
import { changedStat, newStat } from './stat-edit.ts';

describe('stats in the Game designer', () => {
	it('adds lives, money, mana, then points, each with an id of its own', () => {
		const stats: PlayerStat[] = [];
		for (let i = 0; i < 6; i++) stats.push(newStat(stats));
		expect(stats.map((s) => s.id)).toEqual([
			...['lives', 'money', 'mana', 'points', 'points-2', 'points-3']
		]);
		expect(stats.map((s) => s.name).slice(0, 4)).toEqual(['Lives', 'Money', 'Mana', 'Points']);
	});

	it('fills a gap left by a stat taken out', () => {
		expect(newStat([{ id: 'lives' }, { id: 'mana' }]).id).toBe('money');
	});

	it('keeps the start and what is gained within the most', () => {
		const lives = { ...newStat([]), eachDay: 4 };
		expect(changedStat(lives, { most: 2 })).toMatchObject({ start: 2, most: 2, eachDay: 2 });
	});

	it('leaves out a gain of none', () => {
		expect(changedStat({ ...newStat([]), eachNight: 1 }, { eachNight: 0 })).not.toHaveProperty(
			'eachNight'
		);
	});
});
