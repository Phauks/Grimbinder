/**
 * Who is in each voice channel of the group whose page is open. The server says only that it
 * changed (messages.svelte.ts), and each person asks for what they may see: nobody they blocked,
 * or who blocked them.
 */
import { VOICE_NOW_API } from '#lib/core/protocol/messages/messages-protocol.ts';
import type { ChannelFace, ChannelsNow } from '#lib/core/sync/voice-channel.ts';
import { call } from '#lib/features/account/account-api.ts';
import { channelCall } from './channel-call.svelte.ts';

let now = $state.raw<ChannelsNow>({});
let watched: string | undefined;

async function ask(chat: string): Promise<void> {
	try {
		const answer = await call<ChannelsNow>(VOICE_NOW_API, 'POST', { chat });
		if (watched === chat) now = answer;
	} catch {
		// Offline, or no longer in the group: what it said last stands until the next change.
	}
}

export const whoIsIn = {
	/** Everyone in `channel` this person may meet; their own channel's as its call says. */
	of(channel: string): readonly ChannelFace[] {
		const here = channelCall.in(channel) ? Object.values(channelCall.people) : [];
		return here.length ? here : (now[channel] ?? []);
	},
	/** Follows the channels of the group's `chat` while its page is open. */
	watch(chat: string): () => void {
		watched = chat;
		now = {};
		void ask(chat);
		return () => {
			if (watched === chat) watched = undefined;
		};
	},
	/** Someone came or went in one of `chat`'s, or this device may have missed that. */
	changed(chat = watched): void {
		if (watched && watched === chat) void ask(chat);
	}
};
