/** What a report asks of a chat: a line's words, who wrote it, and taking it down (worker/reports.ts). */
import { chatAndChannel } from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import {
	CHANNEL_NAME_LINE,
	headingOfLine
} from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import { WHOLE } from './comings.ts';
import {
	chatRoom,
	lineIn,
	placeOf,
	readersOf,
	tellRoot,
	type MessagesEnv,
	type Tell
} from './places.ts';

/** The words of a line `me` can read, or a channel's, heading's or chat's name, for a report of it. */
export async function messageSeenBy(
	env: MessagesEnv,
	me: string,
	chat: string,
	line: string
): Promise<string | undefined> {
	const place = await placeOf(env, me, chat);
	const id = lineIn(line);
	if (!place?.joined) return undefined;
	const heading = headingOfLine(line);
	if (heading !== undefined) {
		return place.headings.find((each) => each.id === heading)?.name || undefined;
	}
	if (line === CHANNEL_NAME_LINE) {
		if (place.kind === 'several') return place.name || undefined;
		return place.channels.find((channel) => channel.id === place.channel)?.name || undefined;
	}
	return id === undefined
		? undefined
		: (await place.chat.wrote(place.channel, id, place.sight))?.text;
}

/** Who wrote a line, for a report of it; undefined for a channel's or heading's name and a line that is gone. */
export async function messageAuthor(
	env: MessagesEnv,
	id: string,
	line: string
): Promise<string | undefined> {
	const { chat, channel } = chatAndChannel(id);
	const number = line === CHANNEL_NAME_LINE ? undefined : lineIn(line);
	return number === undefined
		? undefined
		: (await chatRoom(env, chat).wrote(channel, number, WHOLE))?.from;
}

/**
 * An admin takes down one reported line, or the name of a channel, a heading or a chat; nothing else in its
 * chat is read. Who to tell. The lines that said a chat's name go with it.
 */
export async function takeDownMessage(env: MessagesEnv, id: string, line: string): Promise<Tell[]> {
	const { chat: of, channel } = chatAndChannel(id);
	const chat = chatRoom(env, of);
	const [info, number] = [await chat.info(channel), lineIn(line)];
	const inThread = info?.on !== undefined;
	if (!info || (!inThread && !info.channels.some((each) => each.id === channel))) return [];
	const readers = () => readersOf({ kind: info.kind, chat, members: info.members }, Date.now());
	const heading = headingOfLine(line);
	if (heading !== undefined) {
		await chat.nameHeading(heading, '');
		return [{ to: await readers(), event: { type: 'list' } }];
	}
	if (line === CHANNEL_NAME_LINE) {
		if (inThread) return [];
		const gone = info.kind === 'several' ? await chat.dropName() : [];
		if (info.kind !== 'several') await chat.nameChannel(channel, '');
		const to = await readers();
		return [
			{ to, event: { type: 'list' } },
			...gone.map((each): Tell => ({ to, event: { type: 'deleted', chat: id, line: each } }))
		];
	}
	if (number === undefined || !(await chat.deleteLine('', channel, number, true))) return [];
	const to = await readers();
	return [
		{ to, event: { type: 'deleted', chat: id, line } },
		...(await tellRoot(env, chat, of, channel, to))
	];
}
