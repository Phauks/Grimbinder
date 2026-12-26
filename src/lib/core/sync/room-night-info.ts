/**
 * What the Storyteller gives one player on that player's own device (plan M161; Trevor,
 * 2026-12-23, "A: Middle of the board"): a question ("Choose 2 players"), info cards, or the
 * Grimoire for a player whose ability looks at it. As with a token held up at a table, that
 * player alone sees it, until they close it or the Storyteller takes it back.
 *
 * The room sends each item only to the member it was given to, and only while they still sit in
 * the seat it was for, so another phone taking the seat never sees it. No other player, no
 * spectator, Public Town or admin is told that anything was sent. The Storyteller hears what the
 * player answered and that they have seen it, never less than what a table shows.
 *
 * An item lasts for the phase it was given in: at dawn, in another game or once the game is over,
 * nothing of it is sent any more (`live`).
 */
import type { Alignment, CharacterId } from '#lib/core/data/index.ts';
import { isAlignmentId } from '#lib/core/data/index.ts';
import { FONT_IDS, type FontId } from '#lib/core/data/fonts.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import type { ClientMessage } from './room-protocol.ts';
import type { RoomState } from './room.ts';
import { STORYTELLER } from './room-voice.ts';
import type { SharedGrimoire } from './shared-grimoire.ts';
import { plannedAnswer } from './slow-plans.ts';

/** One info card, as the Storyteller's Show to player draws it, by ids alone. */
export interface NightInfoCard {
	/** Its words; `**bold**` is supported. */
	title?: string;
	/** What was filled in: a number, Yes, a secret word. */
	detail?: string;
	nowrap?: true;
	font?: FontId;
	characters?: { id: CharacterId; alignment?: Alignment }[];
	/** The players it is about, whom a Storyteller at a table would point at. */
	seats?: SeatId[];
}

/** What the Storyteller gives: `from` is the character it comes from, when the player may know. */
export type NightInfoGiven =
	| { kind: 'ask'; count: number; orNoOne?: true; from?: CharacterId }
	| { kind: 'cards'; cards: NightInfoCard[]; from?: CharacterId }
	| { kind: 'grimoire'; from?: CharacterId };

export type NightInfo = NightInfoGiven & {
	id: string;
	gameId: string;
	/** The phase it was given in (`phaseOf`). */
	phase: string;
	seatId: SeatId;
	memberId: string;
	/** It showed on the player's device. */
	seen?: true;
	/** The player closed it; what it said is kept no longer. */
	closed?: true;
	/** The players chosen, for a question; none when they chose no one. */
	answer?: SeatId[];
};

/** How an item stands, for the Storyteller's device. */
export interface NightInfoStatus {
	id: string;
	seatId: SeatId;
	kind: NightInfoGiven['kind'];
	seen?: true;
	closed?: true;
	answer?: SeatId[];
}

/** An item as its player's device sees it. */
export type NightInfoView = NightInfoGiven & { id: string };

/** The Grimoire for `id`, sent apart from the player's view as it is large. */
export interface NightGrimoireView {
	type: 'night-grimoire';
	id: string;
	grimoire: SharedGrimoire;
}

export type NightInfoHostMessage =
	/** Gives `seatId`'s player this; it replaces what they were given before. */
	| {
			type: 'night-info';
			id: string;
			seatId: SeatId;
			info: NightInfoGiven;
			grimoire?: SharedGrimoire;
	  }
	| { type: 'take-night-info'; id: string };

export type NightInfoPlayerMessage =
	| { type: 'night-answer'; id: string; seats: SeatId[] }
	| { type: 'night-seen'; id: string }
	| { type: 'night-close'; id: string };

const MAX_ID = 100;
const MAX_TEXT = 600;
const MAX_CARDS = 6;
const MAX_CHARACTERS = 30;
const MAX_SEATS = 40;

const isId = (value: unknown): value is string =>
	typeof value === 'string' && value.length > 0 && value.length <= MAX_ID;

const phaseOf = (room: RoomState): string => JSON.stringify(room.public?.now ?? null);

/** Whether `item` still stands: this game and phase, and its player still in its seat. */
function live(room: RoomState, item: NightInfo): boolean {
	return (
		item.gameId === room.gameId &&
		room.ended?.gameId !== room.gameId &&
		item.phase === phaseOf(room) &&
		room.members.some((m) => m.memberId === item.memberId && m.seatId === item.seatId)
	);
}

const liveItems = (room: RoomState): NightInfo[] =>
	(room.nightInfo ?? []).filter((item) => live(room, item));

function withItems(room: RoomState, items: NightInfo[]): RoomState {
	const { nightInfo: _was, ...rest } = room;
	void _was;
	return items.length ? { ...rest, nightInfo: items } : rest;
}

/** Forgets what no longer stands: a new phase or game, a player gone from their seat. */
export function keepNightInfo(room: RoomState): RoomState {
	const kept = liveItems(room);
	return kept.length === (room.nightInfo?.length ?? 0) ? room : withItems(room, kept);
}

const seatsIn = (room: RoomState, raw: unknown): SeatId[] => {
	const known = new Set<unknown>(room.public?.seats.map((s) => s.seatId));
	return Array.isArray(raw)
		? ([...new Set(raw)].filter((s) => known.has(s)).slice(0, MAX_SEATS) as SeatId[])
		: [];
};

const text = (raw: unknown): string | undefined =>
	typeof raw === 'string' && raw.trim() ? raw.slice(0, MAX_TEXT) : undefined;

function parseCard(room: RoomState, raw: unknown): NightInfoCard | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { title, detail, nowrap, font, characters, seats } = raw as Record<string, unknown>;
	const card: NightInfoCard = {};
	const words = text(title);
	const filled = text(detail);
	if (words) card.title = words;
	if (filled) card.detail = filled;
	if (nowrap === true) card.nowrap = true;
	if ((FONT_IDS as readonly unknown[]).includes(font)) card.font = font as FontId;
	const shown = (Array.isArray(characters) ? characters : [])
		.slice(0, MAX_CHARACTERS)
		.flatMap((c: unknown) => {
			const { id, alignment } = (c ?? {}) as Record<string, unknown>;
			if (!isId(id)) return [];
			return [{ id, ...(isAlignmentId(alignment) ? { alignment } : {}) }];
		});
	if (shown.length) card.characters = shown;
	const about = seatsIn(room, seats);
	if (about.length) card.seats = about;
	return card.title || card.detail || card.characters || card.seats ? card : undefined;
}

function parseGiven(room: RoomState, raw: unknown): NightInfoGiven | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { kind, count, orNoOne, cards, from } = raw as Record<string, unknown>;
	const source = isId(from) ? { from } : {};
	if (kind === 'grimoire') return { kind, ...source };
	if (kind === 'ask') {
		const most = room.public?.seats.length ?? 0;
		if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > most)
			return undefined;
		return { kind, count, ...(orNoOne === true ? { orNoOne } : {}), ...source };
	}
	if (kind !== 'cards' || !Array.isArray(cards)) return undefined;
	const parsed = cards.slice(0, MAX_CARDS).flatMap((c) => parseCard(room, c) ?? []);
	return parsed.length ? { kind, cards: parsed, ...source } : undefined;
}

function give(
	room: RoomState,
	message: Extract<NightInfoHostMessage, { type: 'night-info' }>
): RoomState {
	const { id, seatId } = message;
	const info = parseGiven(room, message.info);
	const member = room.members.find((m) => m.seatId === seatId);
	if (!info || !isId(id) || !member || !room.gameId || room.ended?.gameId === room.gameId)
		return room;
	const items = liveItems(room).filter((item) => item.seatId !== seatId && item.id !== id);
	const item: NightInfo = {
		...info,
		id,
		gameId: room.gameId,
		phase: phaseOf(room),
		seatId,
		memberId: member.memberId
	};
	// In a slow game, a player may have said ahead whom they choose.
	const planned = info.kind === 'ask' && plannedAnswer(room, member.memberId, info.count);
	return planned
		? withItems(planned.room, [...items, { ...item, seen: true, answer: planned.seats }])
		: withItems(room, [...items, item]);
}

/** `by`'s own open item `id` as `step` leaves it; the room itself when there is none. */
function changed(
	room: RoomState,
	by: string,
	id: unknown,
	step: (item: NightInfo) => NightInfo | undefined
): RoomState {
	const item = openItem(room, by);
	const next = item && item.id === id ? step(item) : undefined;
	if (!next) return room;
	return withItems(
		room,
		liveItems(room).map((i) => (i.id === next.id ? next : i))
	);
}

/** What `memberId`'s device shows now: not a question it answered, nor what it closed. */
function openItem(room: RoomState, memberId: string): NightInfo | undefined {
	return liveItems(room).find((i) => i.memberId === memberId && !i.closed && !i.answer);
}

/**
 * A message about what one player is given, from `by` (the Storyteller, or a player's member id):
 * the room as it becomes, or `undefined` for any other message.
 */
export function nightInfoMessage(
	room: RoomState,
	by: string,
	message: ClientMessage
): RoomState | undefined {
	switch (message.type) {
		case 'night-info':
			return by === STORYTELLER ? give(room, message) : room;
		case 'take-night-info':
			if (by !== STORYTELLER || !room.nightInfo?.some((i) => i.id === message.id)) return room;
			return withItems(
				room,
				room.nightInfo.filter((i) => i.id !== message.id)
			);
		case 'night-seen':
			return changed(room, by, message.id, (item) =>
				item.seen ? undefined : { ...item, seen: true }
			);
		case 'night-close':
			// A question stays until it is answered or taken back.
			return changed(room, by, message.id, (item) => {
				if (item.kind === 'ask') return undefined;
				const done = { ...item, seen: true as const, closed: true as const };
				return done.kind === 'cards' ? { ...done, cards: [] } : done;
			});
		case 'night-answer':
			return changed(room, by, message.id, (item) => {
				const seats = seatsIn(room, message.seats);
				if (item.kind !== 'ask') return undefined;
				// No one is an answer of its own, never one that was lost on the way.
				const noOne = item.orNoOne && Array.isArray(message.seats) && message.seats.length === 0;
				if (!noOne && seats.length !== item.count) return undefined;
				return { ...item, seen: true, answer: seats };
			});
	}
	return undefined;
}

/** Every item and how it stands, for the Storyteller's device. */
export function nightInfoHostView(room: RoomState): NightInfoStatus[] {
	return liveItems(room).map(({ id, seatId, kind, seen, closed, answer }) => ({
		id,
		seatId,
		kind,
		...(seen ? { seen } : {}),
		...(closed ? { closed } : {}),
		...(answer ? { answer } : {})
	}));
}

/** What `memberId`'s own device shows, if the Storyteller gave them something. */
export function nightInfoPlayerView(room: RoomState, memberId: string): NightInfoView | undefined {
	const item = openItem(room, memberId);
	if (!item) return undefined;
	const from = item.from ? { from: item.from } : {};
	if (item.kind === 'ask') {
		const orNoOne = item.orNoOne ? { orNoOne: item.orNoOne } : {};
		return { id: item.id, kind: 'ask', count: item.count, ...orNoOne, ...from };
	}
	if (item.kind === 'cards') return { id: item.id, kind: 'cards', cards: item.cards, ...from };
	return { id: item.id, kind: 'grimoire', ...from };
}

/** The items whose Grimoire a player is still looking at, with whose device each goes to. */
export function openNightGrimoires(room: RoomState): { id: string; memberId: string }[] {
	return liveItems(room).flatMap((i) =>
		i.kind === 'grimoire' && !i.closed ? [{ id: i.id, memberId: i.memberId }] : []
	);
}
