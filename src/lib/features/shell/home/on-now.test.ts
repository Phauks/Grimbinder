import { describe, expect, it } from 'vitest';
import type { PublicGame } from '#lib/core/sync/public-games.ts';
import { onNowRows } from './on-now.ts';

const person = (username: string) => ({ id: username, username, icon: null, at: 0 });
const invite = (code: string) => ({ id: 1, from: person('Maya'), code, title: 'Saturday', at: 0 });
const group = (...rooms: string[]) => ({
	name: 'Tuesday Table',
	games: rooms.map((room) => ({ room, title: 'Weekly', storyteller: person('Jonas'), at: 0 }))
});
const open = (code: string) => ({ code, host: 'Ines' }) as unknown as PublicGame;

describe('what is on now', () => {
	it('puts invites first, then group games, then public games', () => {
		const rows = onNowRows([invite('111111')], [group('222222')], [open('333333')]);
		expect(rows.map((row) => row.kind)).toEqual(['invite', 'group', 'public']);
	});

	it('lists a room once, by the first way it is known', () => {
		const rows = onNowRows([invite('111111')], [group('111111')], [open('111111')]);
		expect(rows.map((row) => row.kind)).toEqual(['invite']);
	});

	it('shows three at most', () => {
		expect(onNowRows([], [group('1', '2')], [open('3'), open('4')])).toHaveLength(3);
	});
});
