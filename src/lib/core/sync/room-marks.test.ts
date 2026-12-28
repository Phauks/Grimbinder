import { describe, expect, it } from 'vitest';
import type { SeatId } from '#lib/core/model/index.ts';
import type { PublicGameState } from './public-projection.ts';
import { marksAsked, withMarks } from './room-marks.ts';
import { STORYTELLER } from './room-voice.ts';
import {
	hostView,
	join,
	newRoom,
	playerView,
	publish,
	publishTable,
	seat,
	setLook,
	setName,
	townView,
	type RoomState
} from './room.ts';

// Who may show a Supporter or Pro mark, and who in a room is sent it.

const state: PublicGameState = {
	seats: ['a', 'b'].map((id, i) => ({ seatId: id as SeatId, seatNumber: i + 1, dead: false }))
};

/** Alex, who asks for theirs, in seat a; Sam in seat b; Jo watching, who asks too. */
function room(): RoomState {
	let r = publish(newRoom('hash'), 'g1', state);
	for (const m of ['alex', 'sam', 'jo']) r = setName(join(r, m)!, m, { name: m });
	r = seat(seat(r, 'alex', 'a'), 'sam', 'b');
	return setLook(setLook(r, 'jo', { showMark: true }), 'alex', { showMark: true });
}
const answered = (r = room()) =>
	withMarks(
		r,
		new Map([
			['alex', 'supporter'],
			['sam', 'pro'],
			['jo', 'pro']
		])
	);

describe('Supporter and Pro marks in a room', () => {
	it('come only from the server, for those who ask', () => {
		const asked = setLook(room(), 'alex', { showMark: true, mark: 'supporter' } as object);
		expect(playerView(asked, 'sam').marks).toBeUndefined();
		expect([...marksAsked(asked).keys()]).toEqual(['alex', 'jo']);
		// Sam has Pro and never asked.
		expect(playerView(answered(), 'sam').marks).toEqual({ seats: { a: 'supporter' } });
	});

	it("reach those playing and the Storyteller's device, never a spectator or the town", () => {
		expect(hostView(answered()).members[0].mark).toBe('supporter');
		expect(playerView(answered(), 'jo').marks).toBeUndefined();
		expect(JSON.stringify(townView(answered()))).not.toContain('supporter');
	});

	it('go at once when turned off, and stay through another change of look', () => {
		const other = setLook(answered(), 'alex', { showMark: true, tagline: 'Hello' });
		expect(other.members[0].mark).toBe('supporter');
		const off = setLook(answered(), 'alex', {});
		expect(off.members[0]).not.toHaveProperty('mark');
		// An answer that comes late doesn't bring it back.
		expect(answered(off).members[0]).not.toHaveProperty('mark');
	});

	it('end when the account no longer has Pro, and leave the room as it was otherwise', () => {
		const shown = answered();
		expect(answered(shown)).toBe(shown);
		expect(withMarks(shown, new Map())).toBe(shown);
		const ended = withMarks(shown, new Map([['alex', undefined]]));
		expect(playerView(ended, 'sam').marks).toBeUndefined();
	});

	it("show the Storyteller's to seated players", () => {
		const told = (showMark: boolean, from = answered()) =>
			publishTable(from, { type: 'publish', gameId: 'g1', state, showMark }, new Set());
		const both = withMarks(told(true), new Map([[STORYTELLER, 'pro' as const]]));
		expect(playerView(both, 'sam').marks?.storyteller).toBe('pro');
		expect(playerView(both, 'jo').marks).toBeUndefined();
		expect(playerView(told(false, both), 'sam').marks?.storyteller).toBeUndefined();
	});
});
