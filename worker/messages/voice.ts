/** What a group's voice channels (worker/voice-channel/) ask of its chat: who may be in one. */
import {
	chatAndChannel,
	channelId,
	groupOfChat
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { friendGroup } from '../friends/groups.ts';
import { chatRoom, placeOf, readersOf, type MessagesEnv } from './places.ts';

/** A voice channel of a group's chat that is on. */
export interface VoicePlace {
	/** The group's owner, who runs its calls. */
	owner: string;
	/** Everyone who said yes to the group's chat and is still in the group. */
	joined: string[];
}

/** Undefined once it is deleted, or while the chat is off. */
export async function voicePlace(
	env: MessagesEnv,
	thread: string
): Promise<VoicePlace | undefined> {
	const { chat: id, channel } = chatAndChannel(thread);
	const code = groupOfChat(id);
	if (code === undefined) return undefined;
	const group = friendGroup(env, code);
	const [info, ids, held] = await Promise.all([
		group.info(),
		group.members(),
		chatRoom(env, id).info()
	]);
	if (!info || !held || held.off) return undefined;
	if (!held.channels.some((each) => each.id === channel && each.voice)) return undefined;
	const joined = held.members.map((member) => member.id).filter((each) => ids.includes(each));
	return { owner: info.owner, joined };
}

/** The voice channels of a group's chat that `me` may look into and join, by id. */
export async function voiceChannels(env: MessagesEnv, me: string, chat: string): Promise<string[]> {
	const place = await placeOf(env, me, chat);
	if (place?.kind !== 'group' || !place.joined || place.off) return [];
	return place.channels.flatMap((each) => (each.voice ? [channelId(place.id, each.id)] : []));
}

/** Whose open apps hear that someone came to a voice channel of `chat`, or left one. */
export async function voiceReaders(env: MessagesEnv, chat: string): Promise<string[]> {
	const room = chatRoom(env, chat);
	const held = await room.info();
	if (!held) return [];
	return readersOf({ kind: 'group', chat: room, members: held.members }, Date.now());
}
