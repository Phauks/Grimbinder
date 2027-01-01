/**
 * The Storyteller chat in the chat screen (Trevor, 2026-12-17: chat takes over players'
 * messages to the Storyteller, "Yes, as a two-way chat"). Unlike the call's other chats, the
 * room keeps it for the game (core/sync/room-messages.ts, storyteller-chat.ts), so it comes
 * with the room's views, not the call: a phone's own chat, or every player's for the
 * Storyteller. One-way, as the game says at a table, a phone writes and sees nothing back.
 */
import type { ChatLine } from '#lib/core/sync/chat-lines.ts';
import { PRIVATE, type Reaction } from '#lib/core/sync/room-chat.ts';
import type { PlayerMessage } from '#lib/core/sync/room-messages.ts';
import { STORYTELLER } from '#lib/core/sync/room-voice.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { roomImagePath } from '#lib/core/sync/room-images.ts';
import type { RoomInbox } from '#lib/features/room/inbox.svelte.ts';
import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';

/** The Storyteller chat as one device has it. */
export interface StorytellerDesk {
	/** Its lines by the other person's speaker id, oldest first. */
	readonly chats: Readonly<Record<string, readonly ChatLine[]>>;
	/** Who this device may write to in it now. */
	readonly writeTo: readonly string[];
	/** When this device last read each chat, as the room keeps it (the Storyteller's). */
	readonly read: Readonly<Record<string, number>>;
	send(to: string, text: string, replyTo?: string, consult?: boolean): boolean;
	edit(id: string, text: string): boolean;
	react(id: string, emoji: Reaction, on: boolean): boolean;
	pin(id: string, on: boolean): boolean;
	/** Deletes this device's own message, in a slow game. */
	remove(id: string): boolean;
	/** This device read the chat with `to` up to `at`. */
	markRead(to: string, at: number): void;
	/** More than one Storyteller writes in it, all under the one name. */
	readonly several?: boolean;
	/** A reported picture's address, by its hash (the Storyteller's). */
	pictureUrl?(hash: string): string | undefined;
	/** Lets a reported picture stand, or takes it away for this game (the Storyteller's). */
	judge?(hash: string, allow: boolean): void;
}

/** A kept message as the chat screen shows it. */
export function chatLineOf(message: PlayerMessage): ChatLine {
	const { id, memberId, text, at, replyTo, history, edited, reactions, pinned, consult } = message;
	const st = !!message.fromStoryteller;
	return {
		id,
		from: st ? STORYTELLER : memberId,
		to: st ? memberId : STORYTELLER,
		text,
		at,
		scope: PRIVATE,
		...(replyTo && { replyTo }),
		...(history && { history }),
		...(edited && { edited }),
		...(reactions && { reactions }),
		...(pinned && { pinned }),
		...(consult && { consult })
	};
}

/** Another Storyteller reads the chat from here on (plan M237), said in it where they came. */
function joinedLine({ name, at }: { name?: string; at: number }): ChatLine {
	const text = name
		? t('co-storytellers.joinedChat', { name })
		: t('co-storytellers.joinedChatUnnamed');
	const event = { kind: 'joined' as const };
	return { id: `joined:${at}`, from: STORYTELLER, to: '', text, at, scope: PRIVATE, event };
}

/** A player's phone: its own chat with the Storyteller. */
export class PlayerDesk implements StorytellerDesk {
	#player: RoomPlayer;
	constructor(player: RoomPlayer) {
		this.#player = player;
	}
	get several(): boolean {
		return !!this.#player.view?.joinedStorytellers?.length;
	}
	/** Always listed, even empty or closed to it, so the chat list never shifts. */
	get chats(): Record<string, ChatLine[]> {
		const { messages = [], joinedStorytellers: joined = [] } = this.#player.view ?? {};
		const lines = [...messages.map(chatLineOf), ...joined.map(joinedLine)];
		return { [STORYTELLER]: joined.length ? lines.sort((a, b) => a.at - b.at) : lines };
	}
	get writeTo(): string[] {
		return this.#player.view?.inbox ? [STORYTELLER] : [];
	}
	readonly read = {};
	send(_to: string, text: string, replyTo?: string, consult?: boolean): boolean {
		return this.#player.sendMessage(text, consult, replyTo);
	}
	edit(id: string, text: string): boolean {
		return this.#player.changeMessage({ type: 'message-edit', id, text });
	}
	react(id: string, emoji: Reaction, on: boolean): boolean {
		return this.#player.changeMessage({ type: 'message-react', id, emoji, on });
	}
	pin(id: string, on: boolean): boolean {
		return this.#player.changeMessage({ type: 'message-pin', id, on });
	}
	remove(id: string): boolean {
		return this.#player.changeMessage({ type: 'message-delete', id });
	}
	markRead(): void {}
}

/** The Storyteller's device: every player's chat. */
export class HostDesk implements StorytellerDesk {
	#inbox: RoomInbox;
	#members: () => readonly string[];
	#code: () => string | undefined;
	/** The chat goes both ways now (the game, and whether it is played online). */
	twoWay = $state(false);
	constructor(inbox: RoomInbox, members: () => readonly string[], code: () => string | undefined) {
		this.#inbox = inbox;
		this.#members = members;
		this.#code = code;
	}
	/**
	 * Each player's chat, with their reported picture among its lines (Trevor, 2026-10-27:
	 * "notifications from players about bad images also goes" with the messages).
	 */
	get chats(): Record<string, ChatLine[]> {
		const chats: Record<string, ChatLine[]> = {};
		for (const message of this.#inbox.chat)
			(chats[message.memberId] ??= []).push(chatLineOf(message));
		for (const report of this.#inbox.pictureReports) {
			const lines = (chats[report.memberId] ??= []);
			lines.push({
				id: `picture:${report.hash}`,
				from: report.memberId,
				to: STORYTELLER,
				text: '',
				at: report.at ?? 0,
				scope: PRIVATE,
				report: { picture: report.hash, count: report.count }
			});
			lines.sort((a, b) => a.at - b.at);
		}
		return chats;
	}
	pictureUrl(hash: string): string | undefined {
		const code = this.#code();
		return code ? roomImagePath(code, hash) : undefined;
	}
	judge(hash: string, allow: boolean): void {
		this.#inbox.judgePicture(hash, allow);
	}
	get writeTo(): readonly string[] {
		return this.twoWay ? this.#members() : [];
	}
	/** Up to the last message the Storyteller has read in each chat. */
	get read(): Record<string, number> {
		const read: Record<string, number> = {};
		for (const m of this.#inbox.messages)
			if (m.read) read[m.memberId] = Math.max(read[m.memberId] ?? 0, m.at);
		return read;
	}
	send(to: string, text: string, replyTo?: string): boolean {
		return this.#inbox.write(to, text, replyTo);
	}
	edit(id: string, text: string): boolean {
		return this.#inbox.change({ type: 'message-edit', id, text });
	}
	react(id: string, emoji: Reaction, on: boolean): boolean {
		return this.#inbox.change({ type: 'message-react', id, emoji, on });
	}
	pin(id: string, on: boolean): boolean {
		return this.#inbox.change({ type: 'message-pin', id, on });
	}
	remove(id: string): boolean {
		return this.#inbox.change({ type: 'message-delete', id });
	}
	markRead(to: string, at: number): void {
		this.#inbox.readUpTo(to, at);
	}
}
