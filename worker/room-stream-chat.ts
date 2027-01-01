/**
 * Chat's guesses on a streamed game (plan M227, src/lib/core/stream/stream-chat.ts): the room keeps
 * the totals the streamer's device counted for as long as that link is the stream's, and tells that
 * device what the page shows of the game. No other device hears of either.
 */
import type { StreamChat } from '../src/lib/core/stream/stream-chat.ts';
import type { StreamGame } from '../src/lib/core/stream/stream-protocol.ts';
import type { StreamLink } from '../src/lib/core/stream/stream-rules.ts';
import { STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import { sendText, type Attachment } from './room-sockets.ts';

const CHAT_KEY = 'voice-stream-chat';
interface KeptChat {
	/** The link it was counted for, by its secret's hash. */
	hash: string;
	chat: StreamChat;
}

export async function chatOf(
	storage: DurableObjectStorage,
	link: StreamLink
): Promise<StreamChat | undefined> {
	const kept = await storage.get<KeptChat>(CHAT_KEY);
	return kept?.hash === link.hash ? kept.chat : undefined;
}

export const forgetChat = (storage: DurableObjectStorage): Promise<boolean> =>
	storage.delete(CHAT_KEY);

/** The streamer's own totals, in place of their last; anyone else's are left. */
export async function takeChat(
	storage: DurableObjectStorage,
	link: StreamLink | undefined,
	speaker: string,
	chat: StreamChat | null
): Promise<boolean> {
	if (link?.by !== speaker) return false;
	if (!chat) return forgetChat(storage);
	await storage.put(CHAT_KEY, { hash: link.hash, chat } satisfies KeptChat);
	return true;
}

/** What each device was last told, so it hears only of changes; forgotten when the room sleeps. */
const told = new WeakMap<WebSocket, string>();

export function tellStreamer(ctx: DurableObjectState, streamer: string, game: StreamGame): void {
	const text = JSON.stringify(game);
	for (const ws of ctx.getWebSockets()) {
		const who = ws.deserializeAttachment() as Attachment | null;
		const theirs =
			streamer === STORYTELLER
				? who?.role === 'host' && !who.co
				: who?.role === 'player' && who.memberId === streamer;
		if (!theirs || told.get(ws) === text) continue;
		told.set(ws, text);
		sendText(ws, text);
	}
}
