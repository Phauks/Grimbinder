/** The quick emoji people in the call sent just now (core/sync/room-reactions.ts), by speaker id. */
import type { Reaction } from '#lib/core/sync/room-chat.ts';
import { REACTION_SHOWN_MS } from '#lib/core/sync/room-reactions.ts';

/** One person's reaction as it shows; each has its own number, so the same emoji again moves again. */
export interface ShownReaction {
	emoji: Reaction;
	number: number;
}

export class CallReactions {
	/** This device may send one now, as the room last said. */
	allowed = $state(false);
	/** The room has them, with a call or without, whoever may send one now: off, no device has the button. */
	on = $state(false);
	#shown = $state.raw<Readonly<Record<string, ShownReaction>>>({});
	#count = 0;

	of(who: string): ShownReaction | undefined {
		return this.#shown[who];
	}

	/** Everyone whose reaction shows now, by speaker id. */
	get from(): readonly string[] {
		return Object.keys(this.#shown);
	}

	/** `who` sent `emoji`: in place of their last one, until it has shown for its time. */
	show(who: string, emoji: Reaction): void {
		const number = ++this.#count;
		this.#shown = { ...this.#shown, [who]: { emoji, number } };
		setTimeout(() => {
			if (this.#shown[who]?.number !== number) return;
			this.#shown = Object.fromEntries(Object.entries(this.#shown).filter(([id]) => id !== who));
		}, REACTION_SHOWN_MS);
	}
}
