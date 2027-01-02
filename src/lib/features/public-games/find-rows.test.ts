import { describe, expect, it } from 'vitest';
import type { GroupGame } from '#lib/core/protocol/groups/groups-protocol.ts';
import type { ScheduleSummary } from '#lib/core/schedule/schedule.ts';
import type { PublicGame } from '#lib/core/sync/public-games.ts';
import {
	isFull,
	keepsRow,
	laterRows,
	openRows,
	seatsOf,
	wayIn,
	type FindRow
} from './find-rows.ts';

const group = (room: string, title = 'First Round'): GroupGame => ({
	room,
	title,
	storyteller: { id: 's', username: 'sam', icon: null, at: 1 },
	at: 1
});
const listed = (code: string, more: Partial<PublicGame> = {}): PublicGame => ({
	code,
	listing: {
		name: 'Friday town',
		description: 'Bring snacks',
		tags: ['casual'],
		players: 'everyone',
		language: 'en',
		talk: 'voice'
	},
	game: { id: 'last-orders', name: 'Last Orders', host: 'Storyteller' },
	seats: ['Ann', null],
	...more
});
const later = (id: string, at: number, more: Partial<ScheduleSummary> = {}): ScheduleSummary => ({
	id,
	name: id,
	games: ['last-orders'],
	at,
	host: null,
	going: 2,
	seats: 8,
	open: false,
	role: 'not',
	remind: 0,
	...more
});
const keeps = (row: FindRow, filter: Parameters<typeof keepsRow>[1], words = '') =>
	keepsRow(row, filter, words, (tag) => tag);

describe('open games', () => {
	it("lists a group's before the public ones, and a room that is both once", () => {
		const rows = openRows(
			[
				{ name: 'Cafe', games: [group('222222')] },
				{ name: 'Club', games: [group('222222'), group('333333')] }
			],
			[listed('111111'), listed('222222')],
			new Map()
		);
		expect(rows.map((row) => [row.code, row.groups, row.public])).toEqual([
			['222222', ['Cafe', 'Club'], true],
			['333333', ['Club'], false],
			['111111', [], true]
		]);
		expect(rows[0].listed?.listing.name).toBe('Friday town');
	});

	it("leaves out a group's game whose room has closed", () => {
		const groups = [{ name: 'Cafe', games: [group('222222'), group('333333')] }];
		const rooms = new Map([
			['222222', null],
			['333333', { name: 'First Round', seats: 9, seated: 6 }]
		]);
		const rows = openRows(groups, [], rooms);
		expect(rows.map((row) => row.code)).toEqual(['333333']);
		expect(seatsOf(rows[0])).toEqual({ taken: 6, of: 9 });
	});

	it('offers a seat, then watching, then nothing', () => {
		const way = (more: Partial<PublicGame>) =>
			wayIn(openRows([], [listed('111111', more)], new Map())[0]);
		expect(way({})).toBe('join');
		expect(way({ seats: ['Ann', 'Bob'] })).toBe('watch');
		expect(way({ seats: ['Ann', 'Bob'], noSpectators: true })).toBe('full');
		// Nobody has set the table yet.
		expect(way({ seats: [] })).toBe('join');
	});
});

describe('scheduled games', () => {
	it('puts your own and the public ones together, soonest first, each once', () => {
		const mine = [later('b', 2, { role: 'going', shownIn: { public: true, groups: ['Cafe'] } })];
		const open = [later('a', 3, { shownIn: { public: true } }), later('b', 2), later('c', 1)];
		const rows = laterRows(mine, open);
		expect(rows.map((row) => row.key)).toEqual(['c', 'b', 'a']);
		expect(rows[1]).toMatchObject({ groups: ['Cafe'], public: true, game: { role: 'going' } });
	});
});

describe('the filters', () => {
	const [open] = openRows([], [listed('111111')], new Map());
	const [own] = openRows([{ name: 'Cafe', games: [group('222222')] }], [], new Map());
	const [soon] = laterRows([], [later('a', 1, { tags: ['teaching'] })]);

	it('search what a row says, its code, description and tags', () => {
		expect(keeps(open, { search: 'snacks casual' })).toBe(true);
		expect(keeps(open, { search: '111' })).toBe(true);
		expect(keeps(own, { search: 'CAFE' }, 'First Round Cafe')).toBe(true);
		expect(keeps(soon, { search: 'chess' }, 'Sunday cards')).toBe(false);
	});

	it('keep only games that say they match', () => {
		const kept = (filter: Parameters<typeof keepsRow>[1]) =>
			[open, own, soon].filter((row) => keeps(row, filter)).map((row) => row.key);
		expect(kept({})).toEqual(['111111', '222222', 'a']);
		expect(kept({ language: 'en' })).toEqual(['111111']);
		expect(kept({ game: 'last-orders' })).toEqual(['111111', 'a']);
		expect(kept({ tags: ['teaching'] })).toEqual(['a']);
	});

	it('take out a game with no free seat, scheduled ones too', () => {
		const [full] = laterRows([], [later('a', 1, { going: 8 })]);
		expect(isFull(full)).toBe(true);
		expect(keeps(full, { freeSeat: true })).toBe(false);
		expect(keeps(soon, { freeSeat: true })).toBe(true);
		expect(keeps(own, { freeSeat: true })).toBe(true);
	});
});
