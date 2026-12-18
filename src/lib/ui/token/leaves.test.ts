import { describe, expect, it } from 'vitest';
import { describeLeaves, leafLayout, MAX_TOP, TOP_STEP } from './leaves.ts';

describe('leafLayout', () => {
	it('draws no leaves for the nights, which show as numbers instead', () => {
		expect(leafLayout({ firstNight: true, otherNight: true, reminders: 0 })).toEqual([]);
	});

	it('spreads one top leaf per reminder token around the top', () => {
		const leaves = leafLayout({ firstNight: false, otherNight: false, reminders: 3 });
		expect(leaves.map((l) => l.angle)).toEqual([-90 - TOP_STEP, -90, -90 + TOP_STEP]);
	});

	it('draws at most MAX_TOP top leaves', () => {
		const leaves = leafLayout({
			firstNight: false,
			otherNight: false,
			reminders: 20
		});
		expect(leaves).toHaveLength(MAX_TOP);
	});
});

describe('describeLeaves', () => {
	it('reads the leaves out', () => {
		expect(describeLeaves({ firstNight: true, otherNight: false, reminders: 1 })).toBe(
			'wakes on the first night, 1 reminder token'
		);
	});
});
