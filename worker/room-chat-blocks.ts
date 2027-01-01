/**
 * Who holds back whose private messages in a slow game, which keeps them for people who are away
 * and tells them of each (Trevor, 2026-12-25: "Yes, keep private chat"; the approved paper: a
 * blocked person's are neither delivered nor notified). In any other game the reader's device
 * covers them (features/voice/chat/room-blocks.svelte.ts). An account's blocks are in its friend
 * book; those made on a device alone, as a guest's are, the device tells the room.
 */
import type { VoiceClientMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import { friendBook, type FriendsEnv } from './friends/routes.ts';
import { accountOfSpeaker } from './room-accounts.ts';

const BLOCKS = 'chat-blocks';
type Blocks = Record<string, string[]>;

/** `reader`'s device says whom it blocked here. */
export async function setChatBlocks(
	{ storage }: DurableObjectState,
	reader: string,
	{ people }: Extract<VoiceClientMessage, { type: 'voice-chat-blocks' }>
): Promise<void> {
	const all = (await storage.get<Blocks>(BLOCKS)) ?? {};
	if ((all[reader] ?? []).join() === people.join()) return;
	const { [reader]: _was, ...others } = all;
	void _was;
	await storage.put(BLOCKS, people.length ? { ...others, [reader]: people } : others);
}

/** What the last Storyteller blocked doesn't hold for the next one, who has their own. */
export async function forgetChatBlocks({ storage }: DurableObjectState, reader: string) {
	const { [reader]: gone, ...others } = (await storage.get<Blocks>(BLOCKS)) ?? {};
	if (gone) await storage.put(BLOCKS, others);
}

/** Whether `reader` blocked `writer`, on a device here or with their account. */
export async function blocksWriter(
	ctx: DurableObjectState,
	env: Pick<FriendsEnv, 'FRIEND_BOOKS' | 'DATA'>,
	reader: string,
	writer: string
): Promise<boolean> {
	const here = (await ctx.storage.get<Blocks>(BLOCKS))?.[reader];
	if (here?.includes(writer)) return true;
	const [mine, theirs] = await Promise.all([
		accountOfSpeaker(ctx, reader),
		accountOfSpeaker(ctx, writer)
	]);
	if (!mine || !theirs || mine === theirs) return false;
	return (await friendBook(env, mine).relationTo(theirs)).blocked;
}
