import { describe, expect, it } from 'vitest';
import type { FriendAccount } from '#lib/core/protocol/friends/friends-protocol.ts';
import { waitingItems } from './waiting.ts';

const who = (id: string): FriendAccount => ({ id, username: id, icon: null, at: 0 });

describe('what waits for you', () => {
	it('puts invites first, then requests, then scripts, each with its own key', () => {
		const items = waitingItems(
			{
				incoming: [who('wren')],
				invites: [{ id: 1, from: who('priya'), code: '123456', title: 'Garden of Sin', at: 0 }]
			},
			[{ id: 1, from: who('theo'), name: 'Midnight Mass', hash: 'abc', at: 0 }]
		);
		expect(items.map(({ kind, key, from }) => [kind, key, from.id])).toEqual([
			['invite', 'invite:1', 'priya'],
			['request', 'request:wren', 'wren'],
			['script', 'script:1', 'theo']
		]);
	});

	it('is empty with nothing waiting, or before anything loads', () => {
		expect(waitingItems({ incoming: [] }, [])).toEqual([]);
		expect(waitingItems(undefined, undefined)).toEqual([]);
	});
});
