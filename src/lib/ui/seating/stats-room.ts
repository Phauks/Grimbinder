/**
 * The room a player's stats take under their name (SeatStats.svelte, Trevor, 2026-12-24: "Under
 * each name on the board"): two to a row, in a pill below the name badge. The board and the
 * players' grims size and place their seats by it, so a pill never runs off the board, onto the
 * next seat or under a reminder. The same sizes as SeatStats' styles, in px.
 */

/** One stat as a seat shows it. */
export interface ShownStat {
	id: string;
	name: string;
	/** An emoji. */
	icon: string;
	value: number;
}

export interface StatsRoom {
	/** How many stats a seat shows at most; none takes no room. */
	count: number;
	/** The badge size and offset (Board and tokens), which move the name and so the pill. */
	nameSize: number;
	nameOffset: number;
	rootFont: number;
	/** Which seats, in order, have pronouns under the name: their stats sit lower. */
	pronouns?: readonly boolean[];
}

const PER_ROW = 2;
/** The text's size as a share of the token, and its least in rem. */
const FONT = 0.155;
const LEAST_FONT = 0.65;
const LINE = 1.35;

/** How far the pill's top is under the token's centre, as a share of the token. */
const topShare = ({ nameSize, nameOffset, pronouns }: StatsRoom) =>
	0.5 + (pronouns?.includes(true) ? 0.175 : 0.07) * nameSize + nameOffset;

/** The pill's height in px. */
function pillHeight(size: number, { count, rootFont }: StatsRoom): number {
	const font = Math.max(size * FONT, LEAST_FONT * rootFont);
	return font * (Math.ceil(count / PER_ROW) * LINE + 0.24) + 2;
}

/** The pill's box for a seat whose token is centred on `centre`; none for no stats. */
export function statsBox(
	centre: { x: number; y: number },
	size: number,
	room: StatsRoom
): { x: number; y: number; w: number; h: number } | undefined {
	if (!room.count) return undefined;
	const font = Math.max(size * FONT, LEAST_FONT * room.rootFont);
	const h = pillHeight(size, room);
	const w = font * (Math.min(room.count, PER_ROW) * 2.6 + 1.2);
	return { x: centre.x, y: centre.y + topShare(room) * size + h / 2, w, h };
}

/** How far a seat reaches under its token's centre with its stats, in px; 0 for no stats. */
export function reachBelow(size: number, room: StatsRoom | undefined): number {
	const box = room && statsBox({ x: 0, y: 0 }, size, room);
	return box ? box.y + box.h / 2 : 0;
}

/**
 * The token's share of the space between neighbours on the ring: less when a second row of stats
 * hangs under each (the first fits in what the name leaves).
 */
export const tokenShare = (room: StatsRoom | undefined): number =>
	room && room.count > PER_ROW ? 0.6 : 0.72;
