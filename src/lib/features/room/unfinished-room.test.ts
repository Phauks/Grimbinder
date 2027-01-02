import { describe, expect, it } from 'vitest';
import type { PlayerView, ServerMessage } from '#lib/core/sync/room.ts';
import { gameGoing, leftUnfinished, useOf, withPutBy, type RoomUse } from './unfinished-room.ts';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
type View = Pick<Extract<ServerMessage, { type: 'host-view' }>, 'party' | 'lobby' | 'present'>;
const view = (v: unknown) => v as View;
const table = view({ lobby: { open: true, place: 'online', people: [], table: 't' } });

describe('what goes on in the room a device runs', () => {
	const at = { own: 'me', now: 10 * DAY };

	it('is the open table, a game with no Storyteller, or the saved game on the board', () => {
		expect(useOf({}, table, at).playing).toEqual({ kind: 'table' });
		expect(useOf({}, view({ party: { kind: 'x' } }), at).playing).toEqual({
			kind: 'party',
			id: 'x'
		});
		expect(useOf({}, view({}), { ...at, onBoard: 'g1' }).playing).toEqual({
			kind: 'game',
			id: 'g1'
		});
	});

	it('is nothing in the Room, in a game’s lobby and once the saved game is over', () => {
		const before: RoomUse = { playing: { kind: 'table' } };
		const room = view({ lobby: { open: true, place: 'online', people: [] } });
		expect(useOf(before, room, at).playing).toBeUndefined();
		expect(useOf(before, view({ party: { kind: 'x', lobby: [] } }), at).playing).toBeUndefined();
		expect(useOf(before, view({}), { ...at, onBoard: null }).playing).toBeUndefined();
	});

	it('stays as it was while another screen of the app is open', () => {
		const before: RoomUse = { playing: { kind: 'game', id: 'g1' } };
		expect(useOf(before, view({}), at).playing).toEqual(before.playing);
	});

	it('notes when this device was last at a game, and nothing between games', () => {
		expect(useOf({ here: 5 }, table, at).here).toBe(at.now);
		expect(useOf({ here: at.now - 1 }, table, at).here).toBe(at.now - 1);
		const room = view({ lobby: { open: true, place: 'online', people: [] } });
		expect(useOf({ here: 5 }, room, at).here).toBeUndefined();
	});

	it('notes when anyone else was last there, and not itself', () => {
		expect(useOf({}, view({ present: ['me'] }), at).seen).toBeUndefined();
		expect(useOf({}, view({ present: ['me', 'ana'] }), at).seen).toBe(at.now);
		expect(useOf({ seen: 5 }, view({ present: ['me'] }), at).seen).toBe(5);
	});
});

describe('a game left half way', () => {
	const now = 10 * DAY;

	it('keeps its room once its people are gone', () => {
		const playing = { kind: 'table' } as const;
		expect(leftUnfinished({ playing, seen: now - DAY }, now)).toBe(true);
		expect(leftUnfinished({ playing }, now)).toBe(true);
		// They go on together to whatever is played next.
		expect(leftUnfinished({ playing, seen: now - HOUR }, now)).toBe(false);
		expect(leftUnfinished({ seen: now - DAY }, now)).toBe(false);
	});

	it('goes on in the same room when its host looks in the Room, or opens it again', () => {
		const use: RoomUse = { playing: { kind: 'table' }, here: now - HOUR };
		expect(leftUnfinished(use, now)).toBe(false);
		expect(leftUnfinished({ ...use, here: now - DAY }, now)).toBe(true);
		expect(leftUnfinished(use, now, { kind: 'party', id: 'x' })).toBe(true);
		expect(leftUnfinished({ ...use, here: now - DAY }, now, { kind: 'table' })).toBe(false);
	});

	it('that is saved here keeps it only when someone came to it', () => {
		const playing = { kind: 'game', id: 'g1' } as const;
		expect(leftUnfinished({ playing }, now)).toBe(false);
		expect(leftUnfinished({ playing, seen: now - DAY }, now)).toBe(true);
	});

	it('is kept once, and for as long as its room', () => {
		const room = (code: string, putBy: number) => ({ code, putBy });
		const rooms = [room('1', now - 2 * DAY), room('2', now - 31 * DAY), room('3', now - DAY)];
		expect(withPutBy(rooms, room('3', now)).map((r) => r.code)).toEqual(['3', '1']);
	});
});

describe('the game a player’s room has', () => {
	const game = (v: unknown) => gameGoing(v as PlayerView);

	it('goes on from its start until it is over, by its name when no script says it', () => {
		const file = { name: 'Two Cabins' };
		expect(game({ party: { file } })).toEqual({ going: true, name: 'Two Cabins' });
		expect(game({ party: { file, lobby: [] } }).going).toBe(false);
		expect(game({ lobby: { open: true, table: 't' } })).toEqual({
			going: true,
			name: 'Open table'
		});
		expect(game({ lobby: { open: true } }).going).toBe(false);
		const night = { now: { kind: 'night', number: 1 } };
		expect(game({ gameId: 'g', public: night }).going).toBe(true);
		expect(game({ gameId: 'g', public: night, ended: { gameId: 'g' } }).going).toBe(false);
		expect(game({ gameId: 'g', public: { now: { kind: 'setup' } } }).going).toBe(false);
	});
});
