import { describe, expect, it } from 'vitest';
import {
	layoutOf,
	moveChannel,
	moveHeading,
	readLayout,
	sameLayout,
	type LayoutSection
} from './group-layout.ts';

const layout: LayoutSection[] = [
	{ heading: null, channels: ['a'] },
	{ heading: 2, channels: ['b', 'c'] },
	{ heading: 1, channels: [] }
];

describe('a group’s layout', () => {
	it('puts channels with no heading, or one that is gone, first', () => {
		const channels = [{ id: 'b', heading: 2 }, { id: 'a' }, { id: 'c', heading: 9 }];
		expect(layoutOf(channels, [{ id: 2 }, { id: 1 }])).toEqual([
			{ heading: null, channels: ['a', 'c'] },
			{ heading: 2, channels: ['b'] },
			{ heading: 1, channels: [] }
		]);
	});

	it('is read as sent when it names everything once', () => {
		expect(readLayout(layout, ['a', 'b', 'c'], [1, 2])).toEqual(layout);
	});

	it('loses nothing that was added or deleted meanwhile, or named twice', () => {
		const sent = [
			{ heading: 7, channels: ['a', 'gone'] },
			{ heading: 2, channels: ['b', 'a'] }
		];
		expect(readLayout(sent, ['a', 'b', 'new'], [2, 3])).toEqual([
			{ heading: null, channels: ['a', 'new'] },
			{ heading: 2, channels: ['b'] },
			{ heading: 3, channels: [] }
		]);
	});

	it.each([undefined, 'x', [null], [{ heading: 1 }], Array(50).fill({ heading: 1, channels: [] })])(
		'refuses what isn’t one: %j',
		(sent) => expect(readLayout(sent, ['a'], [1])).toBeUndefined()
	);

	it('moves a channel among its own, then on to the next heading', () => {
		const once = moveChannel(layout, 'b', 1);
		expect(once[1].channels).toEqual(['c', 'b']);
		const twice = moveChannel(once, 'b', 1);
		expect(twice.map((section) => section.channels)).toEqual([['a'], ['c'], ['b']]);
		expect(sameLayout(moveChannel(twice, 'b', 1), twice)).toBe(true);
		expect(moveChannel(layout, 'b', -1)[0].channels).toEqual(['a', 'b']);
		expect(sameLayout(moveChannel(layout, 'a', -1), layout)).toBe(true);
	});

	it('moves a heading with its channels, never above those with none', () => {
		expect(moveHeading(layout, 2, 1).map(({ heading }) => heading)).toEqual([null, 1, 2]);
		expect(sameLayout(moveHeading(layout, 2, -1), layout)).toBe(true);
		expect(sameLayout(moveHeading(layout, 1, 1), layout)).toBe(true);
	});
});
