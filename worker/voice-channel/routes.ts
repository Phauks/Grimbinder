/**
 * The way into a group's voice channels and a Workshop item's own call, under `/api/messages`
 * (messages/routes.ts, which has checked who asks): only for people who said yes to the group's
 * chat, or work on the item. A channel is named in the request's body; its socket is at an
 * address that says nothing of the group or the item.
 */
import {
	groupOfChat,
	VOICE_JOIN_API,
	VOICE_NOW_API,
	VOICE_PLAY_API,
	voiceSocketApi,
	type VoiceJoined
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { normaliseRoomCode } from '../../src/lib/core/sync/room-code.ts';
import type { ChannelsNow } from '../../src/lib/core/sync/voice-channel.ts';
import { fail, friendBook, json, type BookEnv } from '../friends/routes.ts';
import type { MessagesRoutesEnv } from '../messages/lines.ts';
import { withAccount } from '../room-accounts.ts';
import { channelAt, channelNamed } from './look.ts';
import { callsIn } from './place.ts';

/** Opens a device's socket to the channel at `path`; undefined for any other path. */
export async function voiceSocket(
	request: Request,
	env: MessagesRoutesEnv,
	path: string
): Promise<Response | undefined> {
	const at = path.startsWith(voiceSocketApi('')) && path.slice(voiceSocketApi('').length);
	if (!at || !/^[0-9a-f]{64}$/.test(at)) return undefined;
	return channelAt(env, at).fetch(await withAccount(request, env));
}

/** Joining a call, or who is in a group's or an item's now, for `me`; undefined for any other path. */
export async function voiceAsked(
	env: MessagesRoutesEnv & BookEnv,
	me: string,
	path: string,
	body: Record<string, unknown>
): Promise<Response | undefined> {
	if (path !== VOICE_JOIN_API && path !== VOICE_NOW_API && path !== VOICE_PLAY_API)
		return undefined;
	const chat = typeof body.chat === 'string' ? body.chat : '';
	const mine = await callsIn(env, me, chat);
	if (path === VOICE_JOIN_API) {
		if (!mine.includes(chat)) return fail(404, 'Not found');
		const id = env.VOICE_CHANNELS.idFromName(chat);
		await env.VOICE_CHANNELS.get(id).open(chat);
		return json({ at: id.toString() } satisfies VoiceJoined);
	}
	if (path === VOICE_PLAY_API) {
		const room = typeof body.room === 'string' ? normaliseRoomCode(body.room) : null;
		// Only a group's channel: the page doesn't offer it in the call of a Workshop item's people.
		if (!room || !groupOfChat(chat) || !mine.includes(chat)) return fail(404, 'Not found');
		const channel = channelNamed(env, chat);
		// Nobody else was in it, so it may have been let go of since.
		await channel.open(chat);
		return (await channel.play(me, room)) ? json({}) : fail(409, 'Not your room');
	}
	const apart = mine.length ? await friendBook(env, me).apart() : [];
	const now = await Promise.all(
		mine.map(async (channel) => [channel, await channelNamed(env, channel).who(me, apart)] as const)
	);
	return json(Object.fromEntries(now) satisfies ChannelsNow);
}
