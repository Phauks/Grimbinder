/** Who may be in a call: a voice channel's, or one for the people who work on a Workshop item. */
import {
	chatAndChannel,
	groupChatId,
	groupOfChat,
	itemOfCall
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import type { ItemDraft } from '../drafts/item-draft.ts';
import { startsTogether, worksOn } from '../drafts/works.ts';
import { tellAll, type MessagesRoutesEnv } from '../messages/lines.ts';
import type { VoicePlace } from '../messages/voice.ts';

export interface CallPlacesEnv extends MessagesRoutesEnv {
	ITEM_DRAFTS: DurableObjectNamespace<ItemDraft>;
}

type Place = Pick<VoicePlace, 'joined'> & Partial<VoicePlace>;

/**
 * Which of `accounts` may be in the call `channel`, and who runs it; undefined when there is no
 * such channel any more. A Workshop item's is for who may open its draft, and its author runs it.
 */
export async function placeFor(
	env: MessagesRoutesEnv,
	channel: string,
	accounts: readonly string[]
): Promise<Place | undefined> {
	const item = itemOfCall(channel);
	if (item === undefined) return env.DATA?.voicePlace(channel);
	const works = await Promise.all(accounts.map((account) => worksOn(env, account, item)));
	return {
		joined: accounts.filter((_, i) => works[i]),
		owner: accounts.find((_, i) => works[i]?.author)
	};
}

/** The calls that `account` may look into and join by naming `chat`: a group's, or an item's one. */
export async function callsIn(
	env: MessagesRoutesEnv,
	account: string,
	chat: string
): Promise<string[]> {
	const code = groupOfChat(chat);
	if (code) return (await env.DATA?.voiceChannels(account, groupChatId(code))) ?? [];
	const item = itemOfCall(chat);
	const works = item && (await worksOn(env, account, item));
	return works && startsTogether(works) ? [chat] : [];
}

/** Tells the open apps of whoever may see it that someone came to `channel` or left. */
export async function tellOfCall(env: CallPlacesEnv, channel: string): Promise<void> {
	const item = itemOfCall(channel);
	if (item !== undefined) {
		// Shown beside the item's draft alone, so only those who have that open.
		await env.ITEM_DRAFTS.get(env.ITEM_DRAFTS.idFromName(item)).tellOfCall();
		return;
	}
	const { chat } = chatAndChannel(channel);
	const to = (await env.DATA?.voiceReaders(chat)) ?? [];
	await tellAll(env, { to, event: { type: 'voice', chat } });
}
