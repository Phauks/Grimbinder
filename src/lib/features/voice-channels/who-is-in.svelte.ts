/**
 * Who is in each voice channel of the groups on the screen, and in the call of a Workshop item's
 * people beside its editor. The server says only that it changed (messages.svelte.ts, and the
 * item's draft), and each person asks for what they may see: nobody they blocked, or who blocked
 * them.
 */
import { chatAndChannel, VOICE_NOW_API } from '#lib/core/protocol/messages/messages-protocol.ts';
import type { ChannelFace, ChannelGame, ChannelsNow } from '#lib/core/sync/voice-channel.ts';
import { call } from '#lib/features/account/account-api.ts';
import { channelCall } from './channel-call.svelte.ts';
import { channelNow } from './channel-now.svelte.ts';

/** By the group's chat, or the item's call. */
let now = $state.raw<Readonly<Record<string, ChannelsNow>>>({});
/** How many places on the screen show each. */
// eslint-disable-next-line svelte/prefer-svelte-reactivity -- nothing draws it
const watched = new Map<string, number>();

async function ask(chat: string): Promise<void> {
	try {
		const answer = await call<ChannelsNow>(VOICE_NOW_API, 'POST', { chat });
		if (watched.has(chat)) now = { ...now, [chat]: answer };
	} catch {
		// Offline, or no longer in the group: what it said last stands until the next change.
	}
}

export const whoIsIn = {
	/** Everyone in `channel` this person may meet; their own channel's as its call says. */
	of(channel: string): readonly ChannelFace[] {
		const here = channelCall.in(channel) ? Object.values(channelCall.people) : [];
		return here.length ? here : (now[chatAndChannel(channel).chat]?.[channel]?.people ?? []);
	},
	/** The game started from `channel`, while people play it. */
	game(channel: string): ChannelGame | undefined {
		return channelCall.in(channel)
			? channelCall.game
			: now[chatAndChannel(channel).chat]?.[channel]?.game;
	},
	/** Follows the channels of the group's `chat`, or an item's call, while something shows them. */
	watch(chat: string): () => void {
		const before = watched.get(chat) ?? 0;
		watched.set(chat, before + 1);
		if (!before) void ask(chat);
		return () => {
			const left = watched.get(chat)! - 1;
			if (left) return void watched.set(chat, left);
			watched.delete(chat);
			now = Object.fromEntries(Object.entries(now).filter(([each]) => each !== chat));
		};
	}
};

channelNow.changed = (chat) => {
	for (const each of chat === undefined ? watched.keys() : [chat])
		if (watched.has(each)) void ask(each);
};
