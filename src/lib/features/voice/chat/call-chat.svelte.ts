/**
 * The chats of a device in its room's call (Trevor, 2026-12-17: "chats are separate, not one
 * long chain"): room chat, the spectators' chat and private messages, with replies, reactions
 * and edits. The room keeps none of it (core/sync/room-chat.ts): this device builds its lines
 * from what reaches it. VoiceCall extends it, so the call's socket carries chat too.
 */
import {
	addLine,
	editLine,
	privatePartner,
	reactLine,
	type ChatLine
} from '#lib/core/sync/chat-lines.ts';
import { SPECTATORS, type Reaction } from '#lib/core/sync/room-chat.ts';
import type { VoiceClientMessage, VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';

/** Each chat keeps at most this many messages on the device. */
const CHAT_KEPT = 200;

/** What the room's view of the call says this device may write. */
interface ChatAllowed {
	on: boolean;
	noChat?: boolean;
	chat?: boolean;
	spectatorChat?: boolean;
	privateTo?: string[];
}

export abstract class CallChat {
	/** This device's own speaker id, from the room. */
	abstract you: string | undefined;
	/**
	 * Room chat said where this device is now, oldest first. Nothing is kept anywhere else: it
	 * empties when this device moves to another room, the call or Town.
	 */
	chat = $state<ChatLine[]>([]);
	/** The Storyteller has typed chat on (a switch of its own beside voice and video). */
	chatOn = $state(false);
	/** This device may type in room chat now. */
	canChat = $state(false);
	/** Room chat's last message didn't go (not allowed now, or too fast). */
	chatRefused = $state(false);
	/**
	 * The spectators' chat, oldest first: spectators and the Storyteller only, never a player.
	 * Kept on this device while it stays in the call; moving rooms doesn't clear it.
	 */
	spectatorChat = $state<ChatLine[]>([]);
	/** This device reads and types in the spectators' chat (a spectator or the Storyteller). */
	canSpectatorChat = $state(false);
	/** The spectators' chat's last message didn't go. */
	spectatorChatRefused = $state(false);
	/**
	 * Private messages, by the other person's speaker id, oldest first. Kept on this device while
	 * it stays in the call; moving rooms doesn't clear them.
	 */
	privateChats = $state<Record<string, ChatLine[]>>({});
	/** Who this device may message privately now, by speaker id (the game decides). */
	privateTo = $state<string[]>([]);
	/** The last private message didn't go. */
	privateRefused = $state(false);
	/** The last edit or reaction didn't go (too fast, or a line the room no longer knows). */
	changeRefused = $state(false);
	/**
	 * When this device last read each chat (chat/conversations.ts), by chat id, in ms since the
	 * epoch: what the chat list's unread counts start from. On this device only, while it is in
	 * the call.
	 */
	chatRead = $state<Record<string, number>>({});

	/** Sends a chat message to the room. */
	protected abstract sendChat(message: VoiceClientMessage): void;

	/**
	 * Types `text` in room chat, to everyone who would hear this device speak now; `replyTo`
	 * answers that line.
	 */
	say(text: string, replyTo?: string): void {
		this.chatRefused = false;
		this.sendChat({ type: 'voice-chat', text, ...(replyTo && { replyTo }) });
	}

	/** Types `text` in the spectators' chat, to the spectators and the Storyteller. */
	sayToSpectators(text: string, replyTo?: string): void {
		this.spectatorChatRefused = false;
		this.sendChat({ type: 'voice-chat', text, channel: SPECTATORS, ...(replyTo && { replyTo }) });
	}

	/** Sends `text` privately to `to` alone. */
	message(to: string, text: string, replyTo?: string): void {
		this.privateRefused = false;
		this.sendChat({ type: 'voice-chat', text, to, ...(replyTo && { replyTo }) });
	}

	/** Changes this device's own line `id` to say `text`, for everyone who got it. */
	edit(id: string, text: string): void {
		this.changeRefused = false;
		this.sendChat({ type: 'voice-chat-edit', id, text });
	}

	/** Adds (`on`) or takes back a reaction to line `id`. */
	react(id: string, emoji: Reaction, on: boolean): void {
		this.changeRefused = false;
		this.sendChat({ type: 'voice-chat-react', id, emoji, on });
	}

	/** This device has read chat `id` up to `at`, its last line's time. */
	markRead(id: string, at: number): void {
		if ((this.chatRead[id] ?? 0) < at) this.chatRead = { ...this.chatRead, [id]: at };
	}

	/** Applies a change to whichever chat holds the line. */
	#change(step: (lines: readonly ChatLine[]) => readonly ChatLine[]): void {
		this.chat = step(this.chat) as ChatLine[];
		this.spectatorChat = step(this.spectatorChat) as ChatLine[];
		const chats: Record<string, ChatLine[]> = {};
		for (const [who, lines] of Object.entries(this.privateChats))
			chats[who] = step(lines) as ChatLine[];
		this.privateChats = chats;
	}

	/** Who this device may write to now, from the room's latest view of the call. */
	protected chatAllowed(view: ChatAllowed): void {
		this.chatOn = view.on && !view.noChat;
		this.canChat = view.chat === true;
		this.canSpectatorChat = view.spectatorChat === true;
		if (!this.canSpectatorChat) this.spectatorChat = [];
		this.privateTo = view.privateTo ?? [];
	}

	/** Takes a chat message from the room; false for any other message. */
	protected chatMessage(message: { type: string }): boolean {
		const chat = message as VoiceServerMessage;
		switch (chat.type) {
			case 'voice-chat': {
				const line = chat.message;
				const partner = this.you && privatePartner(line, this.you);
				if (partner)
					this.privateChats = {
						...this.privateChats,
						[partner]: addLine(this.privateChats[partner] ?? [], line, CHAT_KEPT)
					};
				else if (line.scope === SPECTATORS)
					this.spectatorChat = addLine(this.spectatorChat, line, CHAT_KEPT);
				else this.chat = addLine(this.chat, line, CHAT_KEPT);
				return true;
			}
			case 'voice-chat-edit':
				this.#change((lines) => editLine(lines, chat.id, chat.text, chat.at));
				return true;
			case 'voice-chat-react':
				this.#change((lines) => reactLine(lines, chat.id, chat.from, chat.emoji, chat.on));
				return true;
		}
		return false;
	}

	/** Marks the chat the room refused to take `reason` from; false for any other refusal. */
	protected chatRefusal(reason: string): boolean {
		if (reason === 'voice-chat') this.chatRefused = true;
		else if (reason === 'voice-chat-spectators') this.spectatorChatRefused = true;
		else if (reason === 'voice-chat-private') this.privateRefused = true;
		else if (reason === 'voice-chat-change') this.changeRefused = true;
		else return false;
		return true;
	}
}
