import { describe, expect, it } from 'vitest';
import type { RoomMember } from '#lib/core/sync/room.ts';
import { nameChoices, sharedNames } from './name-choices.ts';

const phone = (memberId: string, name?: string): RoomMember => ({ memberId, name });

describe('names to pick on the reveal (Trevor, 2026-12-04)', () => {
	it('lists the open seats, then the other named phones, then phones with no name', () => {
		const choices = nameChoices(
			['Sam', 'Ana'],
			[phone('a', 'Ana'), phone('b'), phone('c', 'Bo')],
			[],
			[]
		);
		// Trevor, 2026-11-16: the open seats' names come first; Ana's seat is Ana's phone.
		expect(choices.map((c) => [c.key, c.name])).toEqual([
			['seat:Sam', 'Sam'],
			['a', 'Ana'],
			['c', 'Bo'],
			['b', undefined]
		]);
		expect(choices[0].member).toBeUndefined();
		expect(choices[1].member?.memberId).toBe('a');
	});

	it('leaves out names on other seats, ignoring case', () => {
		const choices = nameChoices(
			['sam', 'Kit'],
			[phone('a', 'Ana'), phone('b')],
			['ANA', 'Sam'],
			[]
		);
		expect(choices.map((c) => c.key)).toEqual(['seat:Kit', 'b']);
	});

	it('marks the phones whose name another phone also gave', () => {
		const choices = nameChoices([], [phone('a', 'John'), phone('b', 'John 2')], [], ['a', 'b']);
		expect(choices.map((c) => c.sameName)).toEqual([true, true]);
	});

	it('counts a shared name once per phone, numbered ones under the name they number', () => {
		const members = [
			phone('a', 'John'),
			phone('b', 'John 2'),
			phone('c', 'Agent 47'),
			phone('d', 'Agent 47 2'),
			phone('e', 'Ana')
		];
		expect(sharedNames(members, ['a', 'b', 'c', 'd'])).toEqual([
			{ name: 'John', count: 2 },
			{ name: 'Agent 47', count: 2 }
		]);
	});
});
