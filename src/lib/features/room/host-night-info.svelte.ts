import type { ShareChoices } from '#lib/core/engine/index.ts';
import type { SeatId } from '#lib/core/model/index.ts';
import {
	MAX_GRIMOIRE_BYTES,
	type ClientMessage,
	type NightInfoGiven,
	type NightInfoStatus,
	type SharedGrimoire
} from '#lib/core/sync/room.ts';

/** What goes with the Grimoire a player looks at: every bluff, no history and no notes. */
export const NIGHT_GRIMOIRE: ShareChoices = {
	history: false,
	seatNotes: false,
	gameNotes: false,
	bluffs: true
};

/**
 * What the Storyteller gave players for their night steps (plan M161, core/sync/room-night-info.ts),
 * as the room says it stands. `key` names the button it was sent with, kept here so the button
 * still says so after its step is closed and opened again.
 */
export class HostNightInfo {
	#items = $state.raw<readonly NightInfoStatus[]>([]);
	// eslint-disable-next-line svelte/prefer-svelte-reactivity -- read with `#items`, which changes after it
	readonly #keys = new Map<string, string>();
	readonly #send: (message: ClientMessage) => boolean;

	constructor(send: (message: ClientMessage) => boolean) {
		this.#send = send;
	}

	receive(items: readonly NightInfoStatus[] | undefined): void {
		this.#items = items ?? [];
	}

	/** Gives `seatId`'s player this, in place of what they had; false when offline or too large. */
	give(key: string, seatId: SeatId, info: NightInfoGiven, grimoire?: SharedGrimoire): boolean {
		const id = crypto.randomUUID();
		const message = {
			type: 'night-info',
			id,
			seatId,
			info,
			...(grimoire ? { grimoire } : {})
		} as const;
		if (grimoire && JSON.stringify(message).length > MAX_GRIMOIRE_BYTES) return false;
		if (!this.#send(message)) return false;
		this.#keys.set(id, key);
		return true;
	}

	/** What was sent with the button `key`, while it stands. */
	of(key: string): readonly NightInfoStatus[] {
		return this.#items.filter((item) => this.#keys.get(item.id) === key);
	}

	takeBack(key: string): void {
		for (const { id } of this.of(key)) this.#send({ type: 'take-night-info', id });
	}

	clear(): void {
		this.#items = [];
		this.#keys.clear();
	}
}
