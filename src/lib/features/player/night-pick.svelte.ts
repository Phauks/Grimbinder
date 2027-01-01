import type { SeatId } from '#lib/core/model/index.ts';
import type { RoomPlayer } from '#lib/features/room/player.svelte.ts';

/**
 * The players this player is choosing on their own grim, as the Storyteller asked (plan M161,
 * core/sync/room-night-info.ts): a tap on a seat takes it or lets it go, the oldest going when
 * one too many is tapped, until Confirm sends them.
 */
export class NightPick {
	readonly #player: () => RoomPlayer | undefined;
	#picked = $state.raw<{ id: string; seats: readonly SeatId[] }>();

	constructor(player: () => RoomPlayer | undefined) {
		this.#player = player;
	}

	get #asked() {
		const info = this.#player()?.view?.nightInfo;
		return info?.kind === 'ask' ? info : undefined;
	}

	/** The players tapped so far, in order; none while nothing is asked. */
	get seats(): readonly SeatId[] {
		return this.#asked && this.#picked?.id === this.#asked.id ? this.#picked.seats : [];
	}

	/** Takes the tap on `seatId` while a question is open; false leaves it to the grim. */
	tap(seatId: SeatId): boolean {
		const asked = this.#asked;
		if (!asked || this.#player()?.view?.following) return false;
		const on = this.seats;
		const seats = on.includes(seatId)
			? on.filter((s) => s !== seatId)
			: [...on, seatId].slice(-asked.count);
		this.#picked = { id: asked.id, seats };
		return true;
	}

	/** The seat's ring, as the board draws a seat a reminder in hand picks. */
	marks(seatId: SeatId) {
		return this.seats.includes(seatId)
			? ({ role: 'both', misfit: false, drop: false, from: false } as const)
			: undefined;
	}
}
