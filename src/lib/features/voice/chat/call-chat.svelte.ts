/**
 * The chats of a device in its room's call (Trevor, 2026-12-17: "chats are separate, not one
 * long chain"): room chat, the spectators' chat and private messages, with replies, reactions
 * and edits. This device builds its lines from what reaches it; the room keeps Town's, for the
 * ones it missed, and a slow game's private ones too (worker/room-kept-chat.ts). VoiceCall extends it, so the call's socket carries chat too.
 */
import {
	addLine,
	catchUp,
	deleteLine,
	editLine,
	pinLine,
	privatePartner,
	reactLine,
	withoutHistory,
	type ChatLine
} from '#lib/core/sync/chat-lines.ts';
import { CALL, PRIVATE, SPECTATORS, type Reaction } from '#lib/core/sync/room-chat.ts';
import { isStoryteller, STORYTELLER, type VoiceView } from '#lib/core/sync/room-voice.ts';
import type { VoiceClientMessage, VoiceServerMessage } from '#lib/core/sync/room-voice-protocol.ts';
import type { VoiceCall } from '../voice-call.svelte.ts';
import { keepReadMarks, readMarks } from './read-marks.ts';
import { roomBlocks, type RoomBlocks } from './room-blocks.svelte.ts';
import { Typists } from './typists.svelte.ts';
import type { StorytellerDesk } from './storyteller-desk.svelte.ts';
import type { FollowedSpeaker } from './conversations.ts';
import type { FollowSeen } from '#lib/core/sync/room.ts';

/** Each chat keeps at most this many messages on the device, or a slow game's, which last weeks. */
const CHAT_KEPT = 200;
const SLOW_CHAT_KEPT = 2000;

/** The room chat's id, and the waiting room's, as in chat/conversations.ts. */
const ROOM = 'room';
const WAITING = 'waiting';

/** What the room's view of the call says this device may write. */
interface ChatAllowed {
	on: boolean;
	noChat?: boolean;
	chat?: boolean;
	spectatorChat?: boolean;
	privateTo?: string[];
	keepsChat?: true;
}

export abstract class CallChat {
	/** This device's own speaker id, from the room. */
	abstract you: string | undefined;
	/** The room's code. */
	abstract readonly code: string | undefined;
	/** Who this device's person blocked in the room, and blocking them. */
	get blocks(): RoomBlocks | undefined {
		return this.code ? roomBlocks(this.code) : undefined;
	}
	/** The people blocked, by speaker id. */
	get blocked(): ReadonlySet<string> | undefined {
		return this.blocks?.people;
	}
	/**
	 * Room chat said where this device is now, oldest first. It
	 * empties when this device moves to another room, the call or Town.
	 */
	chat = $state<ChatLine[]>([]);
	/** The Storyteller has typed chat on (a switch of its own beside voice and video). */
	chatOn = $state(false);
	/** This device may type in room chat now. */
	canChat = $state(false);
	/**
	 * A slow game's room keeps its chat, private messages too, until a week after the game (plan
	 * M198): everyone may delete their own.
	 */
	keepsChat = $state(false);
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
	 * Private messages between players, by the other person's speaker id, oldest first. Kept on
	 * this device while it stays in the call; moving rooms doesn't clear them.
	 */
	relayedChats = $state<Record<string, ChatLine[]>>({});
	/** Who this device may message privately through the call now, by speaker id (the game decides). */
	relayedTo = $state<string[]>([]);
	/**
	 * The Storyteller chat, which the room keeps for the game (storyteller-desk.svelte.ts): set
	 * by the screen that has the room.
	 */
	desk = $state.raw<StorytellerDesk>();
	/** It is the waiting room's call (core/sync/room-waiting.ts), not the room's own. */
	waitingRoom = $state.raw(false);
	/**
	 * On the Storyteller's device while the waiting room is on: the other of the two calls, whose
	 * chats show beside this one's.
	 */
	beside = $state.raw<VoiceCall>();
	/** Private chats, the Storyteller chat among them, by the other person's speaker id. */
	get privateChats(): Record<string, readonly ChatLine[]> {
		return { ...this.relayedChats, ...this.desk?.chats };
	}
	/** Who this device may message privately now, by speaker id. */
	get privateTo(): string[] {
		const desk = this.desk?.writeTo ?? [];
		return [...desk, ...this.relayedTo.filter((id) => !desk.includes(id))];
	}
	/** The player this device follows (core/sync/room-follow.ts), whose chats it shows. */
	follows = $state.raw<FollowedSpeaker>();
	/** What that player got since, oldest first, private messages too. */
	followedLines = $state<ChatLine[]>([]);
	/** Who followed whom this game, and who does now. */
	followLog = $state.raw<readonly FollowSeen[]>([]);

	/** This device follows `player` from now, or nobody: another's lines go. */
	follow(player: FollowedSpeaker | undefined): void {
		if (this.follows && this.follows.id !== player?.id) {
			this.followedLines = [];
			this.openChat = undefined;
		} else if (player && !this.follows) this.openChat = undefined;
		// The player keeps their private messages to themselves now: what came goes.
		else if (player && !player.reads && this.follows?.reads)
			this.followedLines = this.followedLines.filter((line) => line.scope !== PRIVATE);
		this.follows = player;
	}
	/** The last private message didn't go. */
	privateRefused = $state(false);
	/** The last edit, reaction or pin didn't go (too fast, or a line the room no longer knows). */
	changeRefused = $state(false);
	/**
	 * The chat this device has open, by id, so coming back to Chat from the grim shows the same
	 * one and a private word is never typed into Town. None: the list, or the first beside it.
	 */
	openChat = $state<string>();
	/**
	 * When this device last read each chat (chat/conversations.ts), by chat id, in ms since the
	 * epoch: what the chat list's unread counts start from. On this device only, while it is in
	 * the call, or for as long as a slow game's room is remembered (read-marks.ts).
	 */
	#read = $state<Record<string, number>>({});
	/** `#read`, with the Storyteller's reading of each player's chat as the room keeps it. */
	get chatRead(): Record<string, number> {
		const read = { ...this.#read };
		for (const [id, at] of Object.entries(this.desk?.read ?? {}))
			read[id] = Math.max(read[id] ?? 0, at);
		return read;
	}

	/** The id of this call's own chat in the list. */
	get #roomChat(): string {
		return this.waitingRoom ? WAITING : ROOM;
	}

	/** Who types now, by chat id: this call's own, `spectators`, or the other's speaker id. */
	readonly typists = new Typists((chat, stop) =>
		this.sendChat({
			type: 'voice-chat-typing',
			...(chat === SPECTATORS ? { channel: SPECTATORS } : chat !== this.#roomChat && { to: chat }),
			...(stop && { stop: true })
		})
	);

	/** Whether the private chat with `to` is the Storyteller chat, kept by the room. */
	#atDesk(to: string): boolean {
		return !!this.desk && (to === STORYTELLER || isStoryteller(this.you));
	}

	/** Whether line `id` is in the Storyteller chat. */
	#deskLine(id: string): boolean {
		return Object.values(this.desk?.chats ?? {}).some((lines) => lines.some((l) => l.id === id));
	}

	/** Sends a chat message to the room; false while there is no connection, and it is lost. */
	protected abstract sendChat(message: VoiceClientMessage): boolean;

	/**
	 * Types `text` in room chat, to everyone who would hear this device speak now; `replyTo`
	 * answers that line. False when it couldn't go, as for the other two.
	 */
	say(text: string, replyTo?: string): boolean {
		const went = this.sendChat({ type: 'voice-chat', text, ...(replyTo && { replyTo }) });
		this.chatRefused = !went;
		return went;
	}

	/** Types `text` in the spectators' chat, to the spectators and the Storyteller. */
	sayToSpectators(text: string, replyTo?: string): boolean {
		const went = this.sendChat({
			type: 'voice-chat',
			text,
			channel: SPECTATORS,
			...(replyTo && { replyTo })
		});
		this.spectatorChatRefused = !went;
		return went;
	}

	/**
	 * Sends `text` privately to `to` alone; with `consult`, a player asks the Storyteller for a
	 * word in private.
	 */
	message(to: string, text: string, replyTo?: string, consult?: boolean): boolean {
		const went = this.#atDesk(to)
			? this.desk!.send(to, text, replyTo, consult)
			: this.sendChat({ type: 'voice-chat', text, to, ...(replyTo && { replyTo }) });
		this.privateRefused = !went;
		return went;
	}

	/** Changes this device's own line `id` to say `text`, for everyone who got it. */
	edit(id: string, text: string): void {
		this.changeRefused = false;
		if (this.#deskLine(id)) this.changeRefused = !this.desk!.edit(id, text);
		else this.changeRefused = !this.sendChat({ type: 'voice-chat-edit', id, text });
	}

	/** Adds (`on`) or takes back a reaction to line `id`. */
	react(id: string, emoji: Reaction, on: boolean): void {
		this.changeRefused = false;
		if (this.#deskLine(id)) this.changeRefused = !this.desk!.react(id, emoji, on);
		else this.changeRefused = !this.sendChat({ type: 'voice-chat-react', id, emoji, on });
	}

	/** Pins (`on`) or unpins line `id`, for everyone in its chat. */
	pinLine(id: string, on: boolean): void {
		this.changeRefused = false;
		if (this.#deskLine(id)) this.changeRefused = !this.desk!.pin(id, on);
		else this.changeRefused = !this.sendChat({ type: 'voice-chat-pin', id, on });
	}

	/** Deletes this device's own line `id`, for everyone who got it, where the room keeps chats. */
	remove(id: string): void {
		this.changeRefused = false;
		if (this.#deskLine(id)) this.changeRefused = !this.desk!.remove(id);
		else this.changeRefused = !this.sendChat({ type: 'voice-chat-delete', id });
	}

	/** This device has read chat `id` up to `at`, its last line's time. */
	markRead(id: string, at: number): void {
		if ((this.#read[id] ?? 0) < at) {
			this.#read = { ...this.#read, [id]: at };
			if (this.keepsChat && this.code) keepReadMarks(this.code, this.#read);
		}
		if (this.#atDesk(id) && this.desk!.chats[id] && (this.desk!.read[id] ?? 0) < at)
			this.desk!.markRead(id, at);
	}

	/** Applies a change to whichever chat holds the line. */
	#change(step: (lines: readonly ChatLine[]) => readonly ChatLine[]): void {
		this.chat = step(this.chat) as ChatLine[];
		this.spectatorChat = step(this.spectatorChat) as ChatLine[];
		const chats: Record<string, ChatLine[]> = {};
		for (const [who, lines] of Object.entries(this.relayedChats))
			chats[who] = step(lines) as ChatLine[];
		this.relayedChats = chats;
		this.followedLines = step(this.followedLines) as ChatLine[];
	}

	/** Who this device may write to now, from the room's latest view of the call. */
	protected chatAllowed(view: ChatAllowed): void {
		this.chatOn = view.on && !view.noChat;
		this.canChat = view.chat === true;
		this.canSpectatorChat = view.spectatorChat === true;
		if (!this.canSpectatorChat) this.spectatorChat = [];
		this.relayedTo = view.privateTo ?? [];
		if (!view.keepsChat) this.keepsChat = false;
		else if (this.code) {
			// Opened again days later, only what came since is new.
			if (!this.keepsChat) this.#read = { ...readMarks(this.code), ...this.#read };
			this.keepsChat = true;
			// The room holds back a blocked person's private messages, as it writes to people who are away.
			this.tellBlocks();
		}
	}

	/** Tells the room whom this device blocked, where it holds back what they write. */
	tellBlocks(): void {
		this.blocks?.tellRoom(
			(people) => this.sendChat({ type: 'voice-chat-blocks', people }),
			this.keepsChat
		);
	}

	get #most(): number {
		return this.keepsChat ? SLOW_CHAT_KEPT : CHAT_KEPT;
	}

	/** The room's kept lines: Town's it missed, or in a slow game all there are, private ones too. */
	#keptChat(lines: readonly ChatLine[], all: boolean): void {
		const town = lines.filter((line) => line.scope !== PRIVATE);
		this.chat = catchUp(this.chat, town, this.#most, all);
		if (!all) return;
		const chats: Record<string, ChatLine[]> = {};
		for (const line of lines) {
			const partner = this.you && privatePartner(line, this.you);
			if (partner) (chats[partner] ??= []).push(line);
		}
		this.relayedChats = chats;
	}

	/** Where this device's words go now (room-chat.ts chatScope). */
	#scope: string | undefined;

	/** Forgets room chat when this device's words start going somewhere else (`host`: the Storyteller's). */
	protected chatMoved(view: VoiceView | undefined, host: boolean): void {
		const storytellerCalls = host && (view?.call?.length ?? 0) > 0;
		const scope = !view ? undefined : view.called || storytellerCalls ? CALL : view.here;
		if (scope === this.#scope) return;
		// Its first place: what came just before the room said where this is was said there.
		const first = this.#scope === undefined;
		this.#scope = scope;
		this.typists.clear(ROOM);
		if (!first && view?.communication.chatOnMove !== 'keep') this.chat = [];
	}

	/** Takes a chat message from the room; false for any other message. */
	protected chatMessage(message: { type: string }): boolean {
		const chat = message as VoiceServerMessage;
		switch (chat.type) {
			case 'voice-chat': {
				const line = chat.message;
				const partner = this.you && privatePartner(line, this.you);
				this.typists.remove(
					partner || (line.scope === SPECTATORS ? SPECTATORS : this.#roomChat),
					line.from
				);
				if (partner)
					this.relayedChats = {
						...this.relayedChats,
						[partner]: addLine(this.relayedChats[partner] ?? [], line, this.#most)
					};
				else if (line.scope === SPECTATORS)
					this.spectatorChat = addLine(this.spectatorChat, line, this.#most);
				else this.chat = addLine(this.chat, line, this.#most);
				return true;
			}
			case 'voice-chat-kept':
				this.#keptChat(chat.lines, !!chat.all);
				return true;
			case 'voice-chat-followed':
				this.followedLines = catchUp(this.followedLines, chat.lines, this.#most);
				return true;
			case 'voice-chat-delete':
				this.#change((lines) => deleteLine(lines, chat.id));
				return true;
			case 'voice-chat-typing':
				this.typists[chat.stop ? 'remove' : 'add'](
					chat.chat === 'private' ? chat.from : chat.chat === ROOM ? this.#roomChat : chat.chat,
					chat.from
				);
				return true;
			case 'voice-chat-edit':
				this.#change((lines) => {
					const next = editLine(lines, chat.id, chat.text, chat.at);
					return this.keepsChat ? next.map(withoutHistory) : next;
				});
				return true;
			case 'voice-chat-react':
				this.#change((lines) => reactLine(lines, chat.id, chat.from, chat.emoji, chat.on));
				return true;
			case 'voice-chat-pin':
				this.#change((lines) => pinLine(lines, chat.id, chat.on));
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
