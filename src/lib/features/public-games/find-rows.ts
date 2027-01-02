/**
 * What Join game's Find a game lists (plan M273; Trevor, 2027-01-02: public and private "feel too
 * separate", and he picked one list): the games open now, a group's first, then the public ones;
 * and under them the games scheduled ahead. A game that reached this device two ways is one row.
 */
import type { GroupGame } from '#lib/core/protocol/groups/groups-protocol.ts';
import type { ScheduleSummary } from '#lib/core/schedule/schedule.ts';
import {
	filterPublicGames,
	seatedCount,
	shownTags,
	type PublicGame,
	type PublicGameFilter,
	type ShownTag
} from '#lib/core/sync/public-games.ts';
import type { GamePreview } from '#lib/features/room/room-preview.ts';

interface Shown {
	key: string;
	/** The names of the viewer's groups it shows in. */
	groups: readonly string[];
	public: boolean;
}

/** A game that is open: listed in Public games, shown in a group, or both. */
export interface OpenRow extends Shown {
	kind: 'open';
	code: string;
	listed?: PublicGame;
	group?: GroupGame;
	/** What the room of a group's own game answered; undefined until it has. */
	room?: GamePreview;
}

export interface LaterRow extends Shown {
	kind: 'later';
	game: ScheduleSummary;
}

export type FindRow = OpenRow | LaterRow;

/**
 * The open games. `rooms` has what the rooms of group games answered, null for one found closed,
 * which isn't listed.
 */
export function openRows(
	groups: readonly { name: string; games: readonly GroupGame[] }[],
	listed: readonly PublicGame[],
	rooms: ReadonlyMap<string, GamePreview | null>
): OpenRow[] {
	const rows = new Map<string, OpenRow>();
	for (const { name, games } of groups) {
		for (const group of games) {
			const code = group.room;
			const before = rows.get(code);
			if (before) {
				rows.set(code, { ...before, groups: [...before.groups, name] });
				continue;
			}
			const room = rooms.get(code);
			if (room === null) continue;
			rows.set(code, { kind: 'open', key: code, code, groups: [name], public: false, group, room });
		}
	}
	for (const game of listed) {
		const { code } = game;
		const before = rows.get(code) ?? { kind: 'open', key: code, code, groups: [] };
		rows.set(code, { ...before, public: true, listed: game });
	}
	return [...rows.values()];
}

/** The scheduled games, soonest first; the account's own are read later, so they win. */
export function laterRows(
	mine: readonly ScheduleSummary[],
	open: readonly ScheduleSummary[]
): LaterRow[] {
	const games = new Map([...open, ...mine].map((game) => [game.id, game]));
	return [...games.values()]
		.sort((a, b) => a.at - b.at)
		.map((game) => ({
			kind: 'later',
			key: game.id,
			groups: game.shownIn?.groups ?? [],
			public: !!game.shownIn?.public,
			game
		}));
}

/** How many of its seats are taken; undefined while nobody has said. */
export function seatsOf(row: FindRow): { taken: number; of: number } | undefined {
	if (row.kind === 'later') return { taken: row.game.going, of: row.game.seats };
	if (row.listed) return { taken: seatedCount(row.listed), of: row.listed.seats.length };
	return row.room?.seats === undefined
		? undefined
		: { taken: row.room.seated ?? 0, of: row.room.seats };
}

/** Every seat is taken, so someone new can only watch. */
export function isFull(row: FindRow): boolean {
	const seats = seatsOf(row);
	return !!seats && seats.of > 0 && seats.taken >= seats.of;
}

export function tagsOf(row: FindRow): ShownTag[] {
	if (row.kind === 'open') return row.listed ? shownTags(row.listed) : [];
	const { tags = [], players = 'everyone' } = row.game;
	return shownTags({ listing: { tags, players } });
}

/** `words` is what else a row says, for the search: its name, game, host and where it is from. */
export function keepsRow(
	row: FindRow,
	filter: PublicGameFilter,
	words: string,
	tagText: (tag: ShownTag) => string
): boolean {
	const { search = '', ...rest } = filter;
	if (row.kind === 'open' && row.listed) {
		if (!filterPublicGames([row.listed], rest).length) return false;
	} else {
		// A private game says neither its language nor, before it is joined, which game it plays.
		if (rest.language) return false;
		if (rest.game && !(row.kind === 'later' && row.game.games.includes(rest.game))) return false;
		if (rest.freeSeat && isFull(row)) return false;
		if (rest.tags?.length && !rest.tags.some((tag) => tagsOf(row).includes(tag))) return false;
	}
	const text = [
		words,
		...(row.kind === 'open' ? [row.code, row.listed?.listing.description] : []),
		...tagsOf(row).map(tagText)
	]
		.join(' ')
		.toLowerCase();
	return search
		.toLowerCase()
		.split(/\s+/)
		.every((word) => text.includes(word));
}

/** Whether a newcomer may sit down, or only watch; neither once it is full and keeps watchers out. */
export function wayIn(row: OpenRow): 'join' | 'watch' | 'full' {
	if (!isFull(row)) return 'join';
	return row.listed?.noSpectators ? 'full' : 'watch';
}
