import { describe, expect, it } from 'vitest';
import type { SoundPack } from '#lib/core/sound/sound-pack.ts';
import { DEFAULT_MOMENT_SOUNDS } from '#lib/core/sound/soundboard.ts';
import { ownFilesOf } from './own-files.ts';
import { asksFor } from './room-needs.ts';
import {
	ownSoundFacts,
	packsPlayed,
	parseRoomSoundPackPath,
	roomSoundPackPath,
	setRoomSoundPacks
} from './room-sound-packs.ts';
import { newRoom, playerView, townView } from './room.ts';

const HASH = 'c'.repeat(64);
const harbour = { hash: HASH, id: 'harbour', name: 'Harbour' };

describe('the sound packs a Storyteller puts in the room', () => {
	it('are kept in the room and shown to phones and the Public Town, then withdrawn', () => {
		const room = setRoomSoundPacks(newRoom('host'), [harbour]);
		const withAlex = { ...room, members: [{ memberId: 'alex', name: 'Alex' }] };
		expect(playerView(withAlex, 'alex').soundPacks).toEqual([harbour]);
		expect(townView(withAlex).soundPacks).toEqual([harbour]);
		const withdrawn = setRoomSoundPacks(withAlex, []);
		expect(withdrawn).not.toHaveProperty('soundPacks');
		expect(townView(withdrawn).soundPacks).toBeUndefined();
	});

	it('change nothing when the same or malformed', () => {
		const room = setRoomSoundPacks(newRoom('host'), [harbour]);
		for (const same of [
			[{ ...harbour }],
			null,
			'harbour',
			[harbour, harbour],
			[{ ...harbour, hash: 'nope' }],
			[{ ...harbour, id: 'Not an id' }],
			[{ ...harbour, name: ' ' }],
			[{ ...harbour, name: 'x'.repeat(61) }],
			[{ ...harbour, own: { bytes: 0, sounds: 1 } }],
			[{ ...harbour, own: { bytes: 9_000_000, sounds: 1 } }],
			[{ ...harbour, own: { bytes: 10, sounds: 51 } }],
			[{ ...harbour, own: { bytes: 10, sounds: 1, paid: 'yes' } }],
			Array.from({ length: 5 }, (_, i) => ({ ...harbour, hash: `${i}`.repeat(64), id: `p${i}` }))
		])
			expect(setRoomSoundPacks(room, same)).toBe(room);
	});

	it('load from a path that names the room and the pack', () => {
		const path = roomSoundPackPath('123456', HASH);
		expect(parseRoomSoundPackPath(path)).toEqual({ code: '123456', hash: HASH });
		expect(parseRoomSoundPackPath(`/api/room/123456/art/${HASH}`)).toBeUndefined();
	});

	it('are asked about as own files only when not on the Workshop', () => {
		const pack = { sounds: [{}, {}] } as unknown as SoundPack;
		const own = ownSoundFacts(pack, 900);
		expect(ownFilesOf(undefined, undefined, [], [harbour, { ...harbour, own }])).toEqual([
			{
				kind: 'sound-pack',
				hash: HASH,
				name: 'Harbour',
				own: { bytes: 900, sounds: 2, pictures: 0, sites: [] }
			}
		]);
		const need = {
			id: 'w1',
			kind: 'sound-pack',
			name: 'Harbour',
			author: 'j',
			version: 1
		} as const;
		expect(asksFor(need, undefined)).toBe(false);
	});
});

describe('packsPlayed', () => {
	it('names each pack the room hears once, and none of the app’s own sounds', () => {
		expect(packsPlayed(DEFAULT_MOMENT_SOUNDS)).toEqual([]);
		expect(
			packsPlayed({
				...DEFAULT_MOMENT_SOUNDS,
				dusk: 'pack:harbour:bell',
				youDie: 'pack:harbour:splash',
				dawn: 'pack:birds:lark',
				button: 'pack:clicks:tap'
			})
		).toEqual(['harbour', 'birds']);
		expect(packsPlayed(DEFAULT_MOMENT_SOUNDS, ['night-meadow', 'pack:themes:night'])).toEqual([
			'themes'
		]);
	});
});
