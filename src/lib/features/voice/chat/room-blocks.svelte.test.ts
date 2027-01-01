import { beforeEach, expect, it, vi } from 'vitest';
import { MAX_RECENT_ROOMS } from '#lib/features/room/recent-rooms.ts';
import { RoomBlocks } from './room-blocks.svelte.ts';

// What a device that isn't signed in blocks in a slow game, whose room holds the messages back.

const SLOW = '482913';

beforeEach(() => localStorage.clear());

const teller = () => vi.fn<(people: string[]) => boolean>(() => true);

it('tells the room nobody is blocked only after an unblock', async () => {
	const tell = teller();
	const blocks = new RoomBlocks(SLOW);
	blocks.tellRoom(tell, true);
	expect(tell).not.toHaveBeenCalled();
	await blocks.set('ann', true);
	expect(tell).toHaveBeenLastCalledWith(['ann']);
	await blocks.set('ann', false);
	expect(tell).toHaveBeenLastCalledWith([]);

	// Opened again later, it has nothing to say.
	const later = teller();
	new RoomBlocks(SLOW).tellRoom(later, true);
	expect(later).not.toHaveBeenCalled();
});

it('says it again when the room couldn’t be told', async () => {
	const tell = teller().mockReturnValueOnce(false);
	const blocks = new RoomBlocks(SLOW);
	await blocks.set('ann', true);
	blocks.tellRoom(tell, true);
	blocks.tellRoom(tell, true);
	blocks.tellRoom(tell, true);
	expect(tell.mock.calls).toEqual([[['ann']], [['ann']]]);
});

it('keeps a slow game’s blocks however many other games follow', async () => {
	const slow = new RoomBlocks(SLOW);
	await slow.set('ann', true);
	slow.tellRoom(teller(), true);
	const codes = [1, 2, 3, 4, 5, 6, 7].map((n) => `12345${n}`);
	for (const code of codes) await new RoomBlocks(code).set('bob', true);
	expect([...new RoomBlocks(SLOW).people]).toEqual(['ann']);
	const kept = codes.filter((code) => new RoomBlocks(code).people.size);
	expect(kept).toEqual(codes.slice(-MAX_RECENT_ROOMS));
});
