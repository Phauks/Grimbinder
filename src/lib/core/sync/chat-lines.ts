/**
 * Chat lines as a phone keeps them (Trevor, 2026-12-17: "allow responding and reacting to
 * individual lines, as well as editing previously submitted messages, and seeing a history for
 * previously submitted messages"). Each phone builds its own lines from what reaches it, so an
 * edit's history holds only the versions this phone saw. The room keeps Town's, for the ones a
 * phone missed, and a slow game's private ones too (worker/room-kept-chat.ts).
 */
import { PRIVATE, type ChatMessage, type Reaction } from './room-chat.ts';

/** What a line in an account's chat may be instead of words: its name is the line's text. */
export type ChatCard = 'script' | 'invite' | 'workshop';

/** What a line in an account's chat says happened, in place of a message. */
export interface ChatEvent {
	/**
	 * `line.from` started the chat, asked others in, joined, left, or named the chat (its name is
	 * the line's text, empty when they took it away). `history` comes from nobody: people added
	 * later may see earlier messages. In a game, `line.from` (its name is the line's text) follows a
	 * player there or stopped, which each device adds itself (room-follow.ts).
	 */
	kind: 'started' | 'asked' | 'joined' | 'left' | 'named' | 'history' | 'follows' | 'unfollows';
	/** Who was asked, or is followed. */
	who?: string[];
	/** They were asked in with the messages from before. */
	history?: true;
}

/** A line with what happened to it since it was sent. */
export interface ChatLine extends ChatMessage {
	/** Earlier versions, oldest first, each with when it was replaced. Empty or absent: unedited. */
	history?: { text: string; at: number }[];
	/** Changed since it was sent, before this device got it: the room keeps no old words. */
	edited?: true;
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
	/** Who wrote in the thread on it and how many messages each, in a group's chat (features/messages). */
	replies?: Record<string, number>;
	/** Someone came or went, or the chat got a name (features/messages): not a message. */
	event?: ChatEvent;
	/** From someone this device's person blocked: its words show only when asked for. */
	covered?: true;
}

/** How many messages are in the thread on `line`. */
export const replyCount = (line: Pick<ChatLine, 'replies'>): number =>
	Object.values(line.replies ?? {}).reduce((sum, n) => sum + n, 0);

/** `line` without how the people in `blocked` reacted, or their messages in its thread. */
export function withoutReactionsOf(from: ChatLine, blocked: ReadonlySet<string>): ChatLine {
	const line = { ...from };
	if (line.replies) {
		line.replies = Object.fromEntries(
			Object.entries(line.replies).filter(([who]) => !blocked.has(who))
		);
	}
	if (!line.reactions) return line;
	const reactions = Object.fromEntries(
		Object.entries(line.reactions)
			.map(([emoji, who]) => [emoji, who.filter((id) => !blocked.has(id))])
			.filter(([, who]) => who.length)
	);
	return { ...line, reactions };
}

/**
 * `lines` in a game's chat, with what the people in `blocked` wrote covered (Trevor, 2026-12-25:
 * "Covered, press to read"): who's lying may turn on it, so it never goes missing unseen.
 */
export function coverBlocked(
	lines: readonly ChatLine[],
	blocked: ReadonlySet<string> | undefined
): readonly ChatLine[] {
	if (!blocked?.size) return lines;
	return lines.map((line) => {
		const seen = withoutReactionsOf(line, blocked);
		// A reported picture is for the Storyteller to judge, whoever it is of.
		return blocked.has(line.from) && !line.report ? { ...seen, covered: true } : seen;
	});
}

/** `lines` with `message` added at the end, keeping at most `max`. */
export function addLine(lines: readonly ChatLine[], message: ChatMessage, max: number): ChatLine[] {
	return [...lines, message].slice(-max);
}

/**
 * `lines` with the ones the room kept (`kept`) put in where they were said: those it missed, and
 * those that changed since. At most `max`, the newest. With `only`, the kept ones are all there
 * are, so any other has been deleted.
 */
export function catchUp(
	lines: readonly ChatLine[],
	kept: readonly ChatLine[],
	max: number,
	only = false
): ChatLine[] {
	const before = new Map(lines.map((line) => [line.id, line]));
	const all = only ? new Map<string, ChatLine>() : new Map(before);
	for (const now of kept) {
		const had = before.get(now.id);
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

/** A line where no old words are kept: one that was changed says only that. */
export function withoutHistory(line: ChatLine): ChatLine {
	const { history, ...now } = line;
	return history ? { ...now, edited: true } : line;
}

/** `lines` without line `id`, which whoever wrote it deleted; `lines` itself when it isn't there. */
export function deleteLine(lines: readonly ChatLine[], id: string): readonly ChatLine[] {
	return lines.some((line) => line.id === id) ? lines.filter((line) => line.id !== id) : lines;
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
