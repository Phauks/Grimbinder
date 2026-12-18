import type { ClientMessage, HostView, PlayerMessage } from '#lib/core/sync/room.ts';
import type { PictureReportView } from '#lib/core/sync/room-pictures.ts';
import type { Reaction } from '#lib/core/sync/room-chat.ts';

/** One line in the Storyteller's Messages: a player's message, or a reported picture. */
export type InboxItem =
	({ kind: 'message' } & PlayerMessage) | ({ kind: 'picture'; id: string } & PictureReportView);

/**
 * The Storyteller's Messages (Trevor, 2026-10-27: "Combine into a communication menu where
 * notifications from players about bad images also goes"): players' messages and reported
 * pictures in one list, newest first. A reported picture stays new until the Storyteller
 * judges it; a message, until it is opened.
 */
export class RoomInbox {
	/** Players' pictures other phones reported, waiting for a verdict (2026-10-27). */
	pictureReports = $state.raw<readonly PictureReportView[]>([]);
	/** The Storyteller chat this game, both sides, oldest first (storyteller-chat.ts). */
	chat = $state.raw<readonly PlayerMessage[]>([]);
	/** Players' messages this game, oldest first: the chat's lines from players. */
	get messages(): readonly PlayerMessage[] {
		return this.chat.filter((m) => !m.fromStoryteller);
	}
	/** Spectators and Grim view may not message (Trevor, 2026-11-03); they may until turned off. */
	spectatorsMuted = $state(false);
	#send: (message: ClientMessage) => boolean;

	constructor(send: (message: ClientMessage) => boolean) {
		this.#send = send;
	}

	receive(view: HostView): void {
		this.pictureReports = view.pictureReports ?? [];
		this.chat = view.messages ?? [];
		this.spectatorsMuted = !!view.spectatorsMuted;
	}

	/** Lets spectators and Grim view message, or stops them. False when offline. */
	allowSpectators(allow: boolean): boolean {
		if (!this.#send({ type: 'spectator-messages', allow })) return false;
		this.spectatorsMuted = !allow;
		return true;
	}

	clear(): void {
		this.pictureReports = [];
		this.chat = [];
	}

	/** Tells the room whether the chat goes both ways now, as the game says. False when offline. */
	setTwoWay(on: boolean): boolean {
		return this.#send({ type: 'storyteller-two-way', on });
	}

	/** Writes in `memberId`'s chat, answering line `replyTo` (two-way). False when offline. */
	write(memberId: string, text: string, replyTo?: string): boolean {
		return this.#send({ type: 'storyteller-message', memberId, text, ...(replyTo && { replyTo }) });
	}

	/** Changes the Storyteller's own line, or reacts to one (two-way). False when offline. */
	change(
		change:
			| { type: 'message-edit'; id: string; text: string }
			| { type: 'message-react'; id: string; emoji: Reaction; on: boolean }
	): boolean {
		return this.#send(change);
	}

	/** Everything, newest first; a report from an older room, with no time, leads. */
	get items(): InboxItem[] {
		const items: InboxItem[] = [
			...this.messages.map((m) => ({ kind: 'message' as const, ...m })),
			...this.pictureReports.map((r) => ({ kind: 'picture' as const, id: r.hash, ...r }))
		];
		return items.sort((a, b) => (b.at ?? Infinity) - (a.at ?? Infinity));
	}

	/** What still waits for the Storyteller: unread messages and pictures to judge. */
	get unread(): number {
		return this.messages.filter((m) => !m.read).length + this.pictureReports.length;
	}

	/** Something waiting needs the Storyteller more than a note does: a consult or a picture. */
	get urgent(): boolean {
		return this.pictureReports.length > 0 || this.messages.some((m) => !m.read && m.consult);
	}

	/**
	 * What waits from one player: unread messages and pictures still to judge, urgent when one
	 * asks to talk or is a reported picture. Players' lines and their seat's mark both show it.
	 */
	waitingFrom(memberId: string | undefined): { count: number; urgent: boolean } {
		if (!memberId) return { count: 0, urgent: false };
		const fresh = this.items.filter(
			(i) => i.memberId === memberId && (i.kind === 'picture' || !i.read)
		);
		return { count: fresh.length, urgent: fresh.some((i) => i.kind === 'picture' || i.consult) };
	}

	/**
	 * The Storyteller opened this message, or marked it unread again (Trevor, 2026-10-28:
	 * "only marked as read when entered").
	 */
	markRead(id: string, read = true): void {
		const message = this.messages.find((m) => m.id === id);
		if (!message || !!message.read === read) return;
		if (!this.#send({ type: read ? 'read-messages' : 'unread-messages', ids: [id] })) return;
		this.chat = this.chat.map((m) => {
			if (m.id !== id) return m;
			if (read) return { ...m, read: true };
			const { read: _read, ...unread } = m;
			void _read;
			return unread;
		});
	}

	/** The Storyteller read `memberId`'s chat up to `at`: its unread messages up to then are read. */
	readUpTo(memberId: string, at: number): void {
		const ids = this.messages
			.filter((m) => m.memberId === memberId && !m.read && m.at <= at)
			.map((m) => m.id);
		if (!ids.length || !this.#send({ type: 'read-messages', ids })) return;
		this.chat = this.chat.map((m) => (ids.includes(m.id) ? { ...m, read: true } : m));
	}

	/** Lets a reported picture stand, or takes the player's picture away for this game. */
	judgePicture(hash: string, allow: boolean): void {
		this.#send({ type: 'judge-picture', hash, allow });
		this.pictureReports = this.pictureReports.filter((r) => r.hash !== hash);
	}
}
