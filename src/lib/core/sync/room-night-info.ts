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
 * With Keep everyone busy on (plan M236; Trevor, 2026-12-31), for a game round one table, every
 * other player gets a card at the same moment (`night-busy`): a harmless question with as many
 * choices, or a card to close, so nobody can tell who is really acting. Those are marked `filler`
 * here and for the Storyteller, never on a player's device, where all are drawn alike (`busy`).
 * A filler card tells how the table voted on the question before it, never who voted or how many
 * were asked something real.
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
	/** How the table voted on the question in `title`, most chosen first (`votesOn`). */
	votes?: NightVotes[];
}

export interface NightVotes {
	seatId: SeatId;
	count: number;
}

/** What the Storyteller gives: `from` is the character it comes from, when the player may know. */
export type NightInfoGiven =
	/** `title` is the question, in place of "Choose 2 players". */
	| { kind: 'ask'; count: number; orNoOne?: true; title?: string; from?: CharacterId; busy?: true }
	| { kind: 'cards'; cards: NightInfoCard[]; from?: CharacterId; busy?: true }
	| { kind: 'grimoire'; from?: CharacterId };

export type NightInfo = NightInfoGiven & {
	id: string;
	gameId: string;
	/** The phase it was given in (`phaseOf`). */
	phase: string;
	seatId: SeatId;
	memberId: string;
	/** Given to keep this player busy while another acts. */
	filler?: true;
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
	/** Given to keep this player busy: `closed` once they are done, and never what they chose. */
	filler?: true;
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
	/**
	 * Gives every player with nothing of their own to do one of these, by their place at the table,
	 * so that neighbours have different ones and comparing them afterwards shows no gap.
	 */
	| { type: 'night-busy'; id: string; given: NightInfoGiven[] }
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
/** The players a card of votes names. */
const MOST_VOTES = 3;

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
	const { kind, count, orNoOne, title, cards, from, busy } = raw as Record<string, unknown>;
	const source = isId(from) ? { from } : {};
	if (kind === 'grimoire') return { kind, ...source };
	const alike = busy === true ? { busy: true as const } : {};
	if (kind === 'ask') {
		const most = room.public?.seats.length ?? 0;
		if (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > most)
			return undefined;
		const words = text(title);
		return {
			kind,
			count,
			...(orNoOne === true ? { orNoOne } : {}),
			...(words ? { title: words } : {}),
			...source,
			...alike
		};
	}
	if (kind !== 'cards' || !Array.isArray(cards)) return undefined;
	const parsed = cards.slice(0, MAX_CARDS).flatMap((c) => parseCard(room, c) ?? []);
	return parsed.length ? { kind, cards: parsed, ...source, ...alike } : undefined;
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

const isOpen = (item: NightInfo): boolean => !item.closed && !item.answer;

/** The players chosen most for the filler question `title`; none when nobody chose anyone. */
function votesOn(items: readonly NightInfo[], title: string): NightVotes[] {
	const counts = new Map<SeatId, number>();
	for (const item of items)
		if (item.filler && item.kind === 'ask' && item.title === title)
			for (const seatId of item.answer ?? []) counts.set(seatId, (counts.get(seatId) ?? 0) + 1);
	return [...counts]
		.map(([seatId, count]) => ({ seatId, count }))
		.sort((a, b) => b.count - a.count)
		.slice(0, MOST_VOTES);
}

/** The last question's votes as a card: the one `mine` answered, else the one most answered. */
function votesCard(items: readonly NightInfo[], mine: NightInfo | undefined) {
	const asked = (item: NightInfo | undefined) =>
		item?.filler && item.kind === 'ask' ? item.title : undefined;
	const answered = items.flatMap((item) => (item.answer?.length ? (asked(item) ?? []) : []));
	const times = (title: string) => answered.filter((t) => t === title).length;
	const most = [...new Set(answered)].sort((a, b) => times(b) - times(a))[0];
	const own = asked(mine);
	const title = own && answered.includes(own) ? own : most;
	return title ? { title, votes: votesOn(items, title) } : undefined;
}

function keepBusy(
	room: RoomState,
	{ id, given }: Extract<NightInfoHostMessage, { type: 'night-busy' }>
): RoomState {
	const { gameId } = room;
	if (!isId(id) || !Array.isArray(given) || !gameId || room.ended?.gameId === gameId) return room;
	const infos = given.slice(0, MAX_SEATS).flatMap((raw) => {
		const info = parseGiven(room, raw);
		return info && info.kind !== 'grimoire' ? [info] : [];
	});
	if (infos.length === 0) return room;
	const items = liveItems(room);
	const fillers = (room.public?.seats ?? []).flatMap(({ seatId }, place): NightInfo[] => {
		const member = room.members.find((m) => m.seatId === seatId);
		const mine = items.find((i) => i.seatId === seatId);
		const info = infos[place % infos.length];
		if (!member || (mine && isOpen(mine) && !mine.filler)) return [];
		// Asked the same way already: the question in front of them stays as it is.
		const same = mine?.kind === 'ask' && info.kind === 'ask' && mine.count === info.count;
		if (mine && isOpen(mine) && same && mine.orNoOne === info.orNoOne) return [];
		const votes = info.kind === 'cards' ? votesCard(items, mine) : undefined;
		return [
			{
				...info,
				...(votes ? { cards: [votes] } : {}),
				id: `${id}:${place}`,
				gameId,
				phase: phaseOf(room),
				seatId,
				memberId: member.memberId,
				filler: true
			}
		];
	});
	const replaced = new Set(fillers.map((f) => f.seatId));
	return fillers.length
		? withItems(room, [...items.filter((i) => !replaced.has(i.seatId)), ...fillers])
		: room;
}

/** Takes `id` back; with the last real one gone, nobody else has anything left to do either. */
function takeBack(room: RoomState, id: string): RoomState {
	const items = room.nightInfo ?? [];
	const taken = items.find((i) => i.id === id);
	if (!taken) return room;
	const rest = items.filter((i) => i !== taken);
	const done = !taken.filler && !rest.some((i) => !i.filler && isOpen(i));
	return withItems(room, done ? rest.filter((i) => !i.filler || !isOpen(i)) : rest);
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
	return liveItems(room).find((i) => i.memberId === memberId && isOpen(i));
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
		case 'night-busy':
			return by === STORYTELLER ? keepBusy(room, message) : room;
		case 'take-night-info':
			return by === STORYTELLER ? takeBack(room, message.id) : room;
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
	return liveItems(room).map((item) => {
		const { id, seatId, kind, filler, seen, closed, answer } = item;
		const read = seen ? { seen } : {};
		if (filler)
			return { id, seatId, kind, filler, ...read, ...(isOpen(item) ? {} : { closed: true }) };
		return {
			id,
			seatId,
			kind,
			...read,
			...(closed ? { closed } : {}),
			...(answer ? { answer } : {})
		};
	});
}

/** What `memberId`'s own device shows, if the Storyteller gave them something. */
export function nightInfoPlayerView(room: RoomState, memberId: string): NightInfoView | undefined {
	const item = openItem(room, memberId);
	if (!item) return undefined;
	const from = item.from ? { from: item.from } : {};
	const busy = item.kind !== 'grimoire' && item.busy ? { busy: item.busy } : {};
	if (item.kind === 'ask') {
		const orNoOne = item.orNoOne ? { orNoOne: item.orNoOne } : {};
		const title = item.title ? { title: item.title } : {};
		return { id: item.id, kind: 'ask', count: item.count, ...orNoOne, ...title, ...from, ...busy };
	}
	if (item.kind === 'cards')
		return { id: item.id, kind: 'cards', cards: item.cards, ...from, ...busy };
	return { id: item.id, kind: 'grimoire', ...from };
}

/** The items whose Grimoire a player is still looking at, with whose device each goes to. */
export function openNightGrimoires(room: RoomState): { id: string; memberId: string }[] {
	return liveItems(room).flatMap((i) =>
		i.kind === 'grimoire' && !i.closed ? [{ id: i.id, memberId: i.memberId }] : []
	);
}
