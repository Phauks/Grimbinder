/**
 * Chat lines as a phone keeps them (Trevor, 2026-12-17: "allow responding and reacting to
 * individual lines, as well as editing previously submitted messages, and seeing a history for
 * previously submitted messages"). Each phone builds its own lines from what reaches it, so an
 * edit's history holds only the versions this phone saw. The room keeps only Town's, for the ones
 * a phone missed (worker/room-town-chat.ts).
 */
import { PRIVATE, type ChatMessage, type Reaction } from './room-chat.ts';

/** What a line in an account's chat may be instead of words: its name is the line's text. */
export type ChatCard = 'script' | 'invite' | 'workshop';

/** A line with what happened to it since it was sent. */
export interface ChatLine extends ChatMessage {
	/** Earlier versions, oldest first, each with when it was replaced. Empty or absent: unedited. */
	history?: { text: string; at: number }[];
	/** Who reacted with each reaction, by speaker id, in the order they did. */
	reactions?: Partial<Record<Reaction, string[]>>;
	/** Kept at hand for everyone in the chat, under Pinned messages. Who pinned it isn't kept. */
	pinned?: true;
	/**
	 * Not a message: other phones reported this player's picture (the Storyteller's side of
	 * their chat), by its hash, how many times, until the Storyteller judges it.
	 */
	report?: { picture: string; count: number };
	/** A script, game invite or Workshop item, in an account's chat (features/messages). */
	card?: ChatCard;
}

/** `lines` with `message` added at the end, keeping at most `max`. */
export function addLine(lines: readonly ChatLine[], message: ChatMessage, max: number): ChatLine[] {
	return [...lines, message].slice(-max);
}

/**
 * `lines` with the ones the room kept (`kept`) put in where they were said: those it missed, and
 * those that changed since. At most `max`, the newest.
 */
export function catchUp(
	lines: readonly ChatLine[],
	kept: readonly ChatLine[],
	max: number
): ChatLine[] {
	const all = new Map(lines.map((line) => [line.id, line]));
	for (const now of kept) {
		const had = all.get(now.id);
		const history = had && editLine([had], now.id, now.text, now.at)[0].history;
		all.set(now.id, { ...now, ...(history && { history }) });
	}
	return [...all.values()].sort((a, b) => a.at - b.at).slice(-max);
}

/** Line `id` now says `text`, its old text in its history; `lines` itself when it isn't there. */
export function editLine(
	lines: readonly ChatLine[],
	id: string,
	text: string,
	at: number
): readonly ChatLine[] {
	const i = lines.findIndex((line) => line.id === id);
	if (i < 0 || lines[i].text === text) return lines;
	const line = lines[i];
	const history = [...(line.history ?? []), { text: line.text, at }];
	return lines.with(i, { ...line, text, history });
}

/** `from` added (`on`) or took back `emoji` on line `id`; `lines` itself when nothing changes. */
export function reactLine(
	lines: readonly ChatLine[],
	id: string,
	from: string,
	emoji: Reaction,
	on: boolean
): readonly ChatLine[] {
	const i = lines.findIndex((line) => line.id === id);
	if (i < 0) return lines;
	const line = lines[i];
	const had = line.reactions?.[emoji] ?? [];
	if (had.includes(from) === on) return lines;
	const who = on ? [...had, from] : had.filter((w) => w !== from);
	const reactions = { ...line.reactions, [emoji]: who };
	if (!who.length) delete reactions[emoji];
	return lines.with(i, { ...line, reactions });
}

/** Line `id` pinned (`on`) or not; `lines` itself when nothing changes. */
export function pinLine(lines: readonly ChatLine[], id: string, on: boolean): readonly ChatLine[] {
	const i = lines.findIndex((line) => line.id === id);
	if (i < 0 || !!lines[i].pinned === on) return lines;
	return lines.with(i, pinnedLine(lines[i], on));
}

/** `line` pinned or not. */
export function pinnedLine<T extends { pinned?: true }>(line: T, on: boolean): T {
	const next = { ...line };
	if (on) next.pinned = true;
	else delete next.pinned;
	return next;
}

/** Who a private message is with, from `me`'s side; none for any other message. */
export function privatePartner(message: ChatMessage, me: string): string | undefined {
	if (message.scope !== PRIVATE) return undefined;
	return message.from === me ? message.to : message.from;
}
