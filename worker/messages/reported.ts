/** What a report asks of a chat: a line's words, who wrote it, and taking it down (worker/reports.ts). */
import { chatAndChannel } from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { CHANNEL_NAME_LINE } from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import { chatRoom, lineIn, placeOf, readersOf, type MessagesEnv, type Tell } from './messages.ts';

/** The words of a line `me` can read, or a channel's name, for a report of it. */
export async function messageSeenBy(
	env: MessagesEnv,
	me: string,
	chat: string,
	line: string
): Promise<string | undefined> {
	const place = await placeOf(env, me, chat);
	const id = lineIn(line);
	if (!place?.joined) return undefined;
	if (line === CHANNEL_NAME_LINE) {
		return place.channels.find((channel) => channel.id === place.channel)?.name || undefined;
	}
	return id === undefined
		? undefined
		: (await place.chat.wrote(place.channel, id, place.since))?.text;
}

/** Who wrote a line, for a report of it; undefined for a channel's name and a line that is gone. */
export async function messageAuthor(
	env: MessagesEnv,
	id: string,
	line: string
): Promise<string | undefined> {
	const { chat, channel } = chatAndChannel(id);
	const number = line === CHANNEL_NAME_LINE ? undefined : lineIn(line);
	return number === undefined
		? undefined
		: (await chatRoom(env, chat).wrote(channel, number, 0))?.from;
}

/**
 * An admin takes down one reported line, or a channel's name; nothing else in its chat is read.
 * Who to tell.
 */
export async function takeDownMessage(env: MessagesEnv, id: string, line: string): Promise<Tell> {
	const { chat: of, channel } = chatAndChannel(id);
	const chat = chatRoom(env, of);
	const [info, number] = [await chat.info(), lineIn(line)];
	const nobody: Tell = { to: [], event: { type: 'list' } };
	if (!info?.channels.some((each) => each.id === channel)) return nobody;
	const to = () => readersOf({ kind: info.kind, chat, members: info.members }, Date.now());
	if (line === CHANNEL_NAME_LINE) {
		await chat.nameChannel(channel, '');
		return { to: await to(), event: { type: 'list' } };
	}
	if (number === undefined || !(await chat.deleteLine('', channel, number, true))) return nobody;
	return {
		to: await to(),
		event: { type: 'deleted', chat: id, line }
	};
}
