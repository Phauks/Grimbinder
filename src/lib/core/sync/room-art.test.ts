import { describe, expect, it } from 'vitest';
import { newRoom, playerView } from './room.ts';
import type { ArtPack } from '#lib/core/art/art-pack.ts';
import {
	ownArtFacts,
	ownFilePreview,
	parseRoomArtPath,
	roomArtPath,
	setRoomArt
} from './room-art.ts';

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

describe("a Storyteller's own pack, not on the Workshop", () => {
	const own = { bytes: 1200, pictures: 2, sites: ['example.com'] };

	it('carries what a player is shown before trusting it', () => {
		const offered = setRoomArt(newRoom('host'), { hash: HASH, name: 'Inked', own });
		expect(offered.art).toEqual({ hash: HASH, name: 'Inked', own });
		expect(setRoomArt(offered, { hash: HASH, name: 'Inked', own: { ...own } })).toBe(offered);
		expect(setRoomArt(offered, { hash: HASH, name: 'Inked' }).art).toEqual({
			hash: HASH,
			name: 'Inked'
		});
	});

	it('says when the Storyteller bought it, so nobody keeps it', () => {
		const bought = { ...own, paid: true as const };
		const offered = setRoomArt(newRoom('host'), { hash: HASH, name: 'Inked', own: bought });
		expect(offered.art?.own).toEqual(bought);
	});

	it('changes nothing for malformed facts', () => {
		const room = newRoom('host');
		for (const bad of [
			{ ...own, bytes: 0 },
			{ ...own, bytes: 3_000_000 },
			{ ...own, pictures: -1 },
			{ ...own, paid: 'yes' },
			{ ...own, sites: ['not a host'] },
			{ ...own, sites: Array.from({ length: 21 }, (_, i) => `s${i}.com`) }
		])
			expect(setRoomArt(room, { hash: HASH, name: 'Inked', own: bad })).toBe(room);
	});

	it('counts the pictures a pack holds and the sites the rest come from', () => {
		const pack: ArtPack = {
			kind: 'art-pack',
			format: 1,
			id: 'inked',
			name: 'Inked',
			pictures: {
				imp: { default: 'https://www.Example.com/imp.png' },
				chef: { good: 'data:image/png;base64,AAAA', evil: 'https://pics.test/chef.png' },
				monk: { default: 'data:image/webp;base64,AAAA' }
			}
		};
		expect(ownArtFacts(pack, 900)).toEqual({
			bytes: 900,
			pictures: 2,
			sites: ['example.com', 'pics.test']
		});
	});
});

describe('an own file as a player inspects it', () => {
	it('is laid out, with pictures held in the file cut short', () => {
		const long = `data:image/png;base64,${'A'.repeat(200)}`;
		const shown = ownFilePreview(JSON.stringify({ name: 'Inked', pictures: { imp: long } }));
		expect(shown).toContain('"name": "Inked"');
		expect(shown).toContain(`"${long.slice(0, 48)}…"`);
		expect(shown).not.toContain(long);
	});

	it('shows text that is not JSON as it came', () => {
		expect(ownFilePreview('not json')).toBe('not json');
	});
});
