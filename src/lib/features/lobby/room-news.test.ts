import { describe, expect, it } from 'vitest';
import type { PlayerView } from '#lib/core/sync/room.ts';
import { roomNews } from './room-news.ts';

const me = { memberId: 'bob', name: 'Bob' };
const view = (lobby?: Partial<NonNullable<PlayerView['lobby']>>): PlayerView =>
	({
		me,
		...(lobby && { lobby: { open: true, place: 'online', people: [], ...lobby } })
	}) as unknown as PlayerView;

describe('roomNews', () => {
	it('is none while people gather, or before the room has answered', () => {
		expect(roomNews(undefined, false)).toBeUndefined();
		expect(roomNews(view({}), false)).toBeUndefined();
		expect(roomNews(view({ offered: 'ann' }), false)).toBeUndefined();
	});
	it('is that this person was asked to be the Storyteller', () => {
		expect(roomNews(view({ offered: 'bob' }), false)).toBe('asked');
	});
	it('is that the game started, except on the device that runs the room', () => {
		expect(roomNews(view(), false)).toBe('game');
		expect(roomNews(view(), true)).toBeUndefined();
	});
});
