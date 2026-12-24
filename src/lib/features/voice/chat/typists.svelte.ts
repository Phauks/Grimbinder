/**
 * Who is typing in each of this device's chats (core/sync/chat-typing.ts), for a game's call
 * and for the account's messages, and when to say that this device's own person is.
 */
import { TYPING_EVERY_MS, TYPING_IDLE_MS, TYPING_SHOWN_MS } from '#lib/core/sync/chat-typing.ts';

export class Typists {
	/** By chat id, the people typing in it, in the order they began. */
	#in = $state.raw<Readonly<Record<string, readonly string[]>>>({});
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- only timers, never shown
	readonly #timers = new Map<string, ReturnType<typeof setTimeout>>();
	/** The chat this device last said it types in, and when. */
	#said: { chat: string; at: number } | undefined;
	/** Runs out when the person's hands have been off the keys for a while. */
	#idle: ReturnType<typeof setTimeout> | undefined;
	readonly #say: (chat: string, stop: boolean) => void;

	/** `say` tells the others in a chat that this device's person types there, or stopped. */
	constructor(say: (chat: string, stop: boolean) => void) {
		this.#say = say;
	}

	in(chat: string): readonly string[] {
		return this.#in[chat] ?? [];
	}

	/** `who` types in `chat`: shown until their app stops saying so, or their line comes. */
	add(chat: string, who: string): void {
		const key = `${chat} ${who}`;
		clearTimeout(this.#timers.get(key));
		this.#timers.set(
			key,
			setTimeout(() => this.remove(chat, who), TYPING_SHOWN_MS)
		);
		const now = this.in(chat);
		if (!now.includes(who)) this.#in = { ...this.#in, [chat]: [...now, who] };
	}

	remove(chat: string, who: string): void {
		const key = `${chat} ${who}`;
		clearTimeout(this.#timers.get(key));
		this.#timers.delete(key);
		const now = this.in(chat);
		if (now.includes(who)) {
			this.#in = { ...this.#in, [chat]: now.filter((other) => other !== who) };
		}
	}

	/** Forgets who types in `chat`, or in every chat. */
	clear(chat?: string): void {
		for (const [id, people] of Object.entries(this.#in)) {
			if (chat === undefined || id === chat) for (const who of people) this.remove(id, who);
		}
		if (chat === undefined) this.sent();
	}

	/**
	 * What stands in the field of `chat` changed under the person's hands: says so at once, then
	 * every few seconds while they go on, and that they stopped once they pause or it is empty.
	 */
	typed(chat: string, text: string): void {
		if (!text.trim()) return this.stopped(chat);
		clearTimeout(this.#idle);
		this.#idle = setTimeout(() => this.stopped(chat), TYPING_IDLE_MS);
		const now = Date.now();
		if (this.#said?.chat === chat && now - this.#said.at < TYPING_EVERY_MS) return;
		this.#said = { chat, at: now };
		this.#say(chat, false);
	}

	/** The person paused, the field was emptied, or the chat left. */
	stopped(chat: string): void {
		const said = this.#said;
		if (said?.chat !== chat) return;
		this.sent();
		this.#say(chat, true);
	}

	/** The message went, which ends it for the others without a word. */
	sent(): void {
		clearTimeout(this.#idle);
		this.#said = undefined;
	}
}
