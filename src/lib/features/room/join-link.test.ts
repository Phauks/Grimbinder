import { describe, expect, it } from 'vitest';
import { scannedRoom } from '#lib/core/sync/room-code.ts';
import { sharedRoomPath } from './join-link.ts';

const CODE = '482913';
const SHARED = `https://example.test/join/${CODE}#pick`;

describe('a shared room link', () => {
	it("becomes Join game's own address, with its code filled in", () => {
		expect(sharedRoomPath(new URL(SHARED))).toBe(`/join-game#${CODE}`);
	});

	it('leaves the player view and every other address alone', () => {
		for (const path of [`/join/${CODE}`, '/join/48#pick', `/join-game#${CODE}`, '/room#pick']) {
			expect(sharedRoomPath(new URL(path, SHARED))).toBeUndefined();
		}
	});

	it('is read by the scanner', () => {
		expect(scannedRoom(SHARED)).toEqual({ kind: 'join', code: CODE });
	});
});
