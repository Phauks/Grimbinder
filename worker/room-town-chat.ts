/**
 * Town's messages, kept while their game goes on so that people whose connection was lost, or who
 * closed the app, get the ones they missed (Trevor, 2026-12-24: "Messages sent in town don't
 * arrive for everyone"; his pick "Yes, kept until the game ends"). Only what was said to everyone
 * in Town, only for the people the room knows were in it then, and only as each line reads now.
 * Gone when the game is over or another starts, when the Storyteller turns chat off, and with the
 * room. No other chat is kept (room-chat.ts), nor any of the waiting room's.
 */
import { TOWN, STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import type { ChatLine } from '../src/lib/core/sync/chat-lines.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';

const PREFIX = 'town-chat:';
/** The most lines kept; the oldest goes first. */
export const TOWN_CHAT_KEPT = 200;

interface KeptLine {
	line: ChatLine;
	/** Whom it was for, its sender too, by speaker id. */
	for: string[];
	/** The game it was said in; none before the first. */
	game?: string;
}

/** By time, so a list of them is in the order they were said. */
const keyOf = (line: ChatLine) => `${PREFIX}${String(line.at).padStart(15, '0')}:${line.id}`;

/** The room a chat is in; `townChat` false where nothing said is kept (room-waiting.ts). */
export interface ChatHost {
	ctx: DurableObjectState;
	townChat?: false;
}

async function allKept({ ctx, townChat }: ChatHost): Promise<Map<string, KeptLine>> {
	return townChat === false ? new Map() : ctx.storage.list<KeptLine>({ prefix: PREFIX });
}

/** Keeps `line`, said in Town to `who`; not once the game is over. */
export async function keepTownLine(
	host: ChatHost,
	room: RoomState,
	line: ChatLine,
	who: string[]
): Promise<void> {
	if (line.scope !== TOWN || room.ended || host.townChat === false) return;
	const kept: KeptLine = { line, for: who, ...(room.gameId && { game: room.gameId }) };
	await host.ctx.storage.put(keyOf(line), kept);
	const keys = [...(await allKept(host)).keys()];
	const over = keys.slice(0, -TOWN_CHAT_KEPT);
	if (over.length) await host.ctx.storage.delete(over);
}

/** Who said line `id` and whom it was for, when it is kept. */
export async function keptTownLine(
	host: ChatHost,
	id: string
): Promise<{ from: string; to: string[] } | undefined> {
	const found = [...(await allKept(host)).values()].find(({ line }) => line.id === id);
	return found && { from: found.line.from, to: found.for };
}

/** Line `id` changed (its words, a reaction, a pin): the kept one does too, with no old words left. */
export async function changeTownLine(
	host: ChatHost,
	id: string,
	step: (lines: readonly ChatLine[]) => readonly ChatLine[]
): Promise<void> {
	for (const [key, kept] of await allKept(host)) {
		if (kept.line.id !== id) continue;
		const { history: _old, ...line } = step([kept.line])[0];
		void _old;
		await host.ctx.storage.put(key, { ...kept, line });
		return;
	}
}

/** Every kept line that was for `speaker`, oldest first. */
export async function townLinesFor(host: ChatHost, speaker: string): Promise<ChatLine[]> {
	return [...(await allKept(host)).values()]
		.filter((kept) => kept.for.includes(speaker))
		.map(({ line }) => line);
}

export async function forgetTownChat(host: ChatHost): Promise<void> {
	const keys = [...(await allKept(host)).keys()];
	// A Durable Object deletes at most 128 keys at a time.
	for (let i = 0; i < keys.length; i += 128) await host.ctx.storage.delete(keys.slice(i, i + 128));
}

/**
 * The room changed: lines go with their game, and someone no longer in the room gets none, even
 * if they come back.
 */
export async function settleTownChat(host: ChatHost, room: RoomState): Promise<void> {
	if (room.ended) return forgetTownChat(host);
	const here = new Set([STORYTELLER, ...room.members.map((m) => m.memberId)]);
	for (const [key, kept] of await allKept(host)) {
		if (kept.game !== room.gameId) await host.ctx.storage.delete(key);
		else if (kept.for.some((who) => !here.has(who)))
			await host.ctx.storage.put(key, { ...kept, for: kept.for.filter((who) => here.has(who)) });
	}
}
