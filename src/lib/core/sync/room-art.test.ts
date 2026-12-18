import { describe, expect, it } from 'vitest';
import { newRoom, playerView } from './room.ts';
import { parseRoomArtPath, roomArtPath, setRoomArt } from './room-art.ts';

const HASH = 'a'.repeat(64);

describe('the art pack a Storyteller offers the room', () => {
	it('is kept in the room and shown to phones, then withdrawn', () => {
		const offered = setRoomArt(newRoom('host'), { hash: HASH, name: 'Inked' });
		expect(offered.art).toEqual({ hash: HASH, name: 'Inked' });
		const withAlex = { ...offered, members: [{ memberId: 'alex', name: 'Alex' }] };
		expect(playerView(withAlex, 'alex').art).toEqual({ hash: HASH, name: 'Inked' });
		const withdrawn = setRoomArt(withAlex, null);
		expect(withdrawn.art).toBeUndefined();
		expect(playerView(withdrawn, 'alex').art).toBeUndefined();
	});

	it('changes nothing for the same pack or a malformed one', () => {
		const offered = setRoomArt(newRoom('host'), { hash: HASH, name: 'Inked' });
		expect(setRoomArt(offered, { hash: HASH, name: 'Inked' })).toBe(offered);
		expect(setRoomArt(offered, { hash: 'nope', name: 'Inked' })).toBe(offered);
		expect(setRoomArt(offered, { hash: HASH, name: '' })).toBe(offered);
		expect(setRoomArt(offered, { hash: HASH, name: 'x'.repeat(61) })).toBe(offered);
	});

	it('loads from a path that names the room and the pack', () => {
		expect(parseRoomArtPath(roomArtPath('123456', HASH))).toEqual({ code: '123456', hash: HASH });
		expect(parseRoomArtPath(`/api/room/123456/image/${HASH}`)).toBeUndefined();
	});
});
