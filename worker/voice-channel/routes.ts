/**
 * The way into a group's voice channels, under `/api/messages` (messages/routes.ts, which has
 * checked who asks): only for people who said yes to the group's chat. A channel is named in the
 * request's body; its socket is at an address that says nothing of the group.
 */
import {
	groupOfChat,
	groupChatId,
	VOICE_JOIN_API,
	VOICE_NOW_API,
	voiceSocketApi,
	type VoiceJoined
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import type { ChannelsNow } from '../../src/lib/core/sync/voice-channel.ts';
import { fail, friendBook, json, type BookEnv } from '../friends/routes.ts';
import type { MessagesRoutesEnv } from '../messages/lines.ts';
import { withAccount } from '../room-accounts.ts';
import { channelAt, channelNamed } from './look.ts';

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

/** Joining a channel, or who is in a group's now, for `me`; undefined for any other path. */
export async function voiceAsked(
	env: MessagesRoutesEnv & BookEnv,
	me: string,
	path: string,
	body: Record<string, unknown>
): Promise<Response | undefined> {
	if (path !== VOICE_JOIN_API && path !== VOICE_NOW_API) return undefined;
	const chat = typeof body.chat === 'string' ? body.chat : '';
	const code = groupOfChat(chat);
	const mine = code ? ((await env.DATA?.voiceChannels(me, groupChatId(code))) ?? []) : [];
	if (path === VOICE_JOIN_API) {
		if (!mine.includes(chat)) return fail(404, 'Not found');
		const id = env.VOICE_CHANNELS.idFromName(chat);
		await env.VOICE_CHANNELS.get(id).open(chat);
		return json({ at: id.toString() } satisfies VoiceJoined);
	}
	const apart = mine.length ? await friendBook(env, me).apart() : [];
	const now = await Promise.all(
		mine.map(async (channel) => [channel, await channelNamed(env, channel).who(me, apart)] as const)
	);
	return json(Object.fromEntries(now) satisfies ChannelsNow);
}
