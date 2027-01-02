import type { PublicListing } from '#lib/core/sync/public-games.ts';
import type { ClientMessage, ServerMessage } from '#lib/core/sync/room-protocol.ts';

type ListingMessage = Extract<ServerMessage, { type: 'listing' }>;

/**
 * This device's room's place in Public games (lobbies step 1). The room keeps the listing and
 * says it on every connect; one set before the room is open, or while offline, is sent once
 * the room is back.
 */
export class HostListing {
	/** The room's listing as it last said; null when not listed; undefined until it says. */
	current = $state.raw<PublicListing | null>();
	/** Why the room turned the last listing down. */
	refused = $state<ListingMessage['refused']>();
	#pending = $state.raw<PublicListing | null>();
	readonly #send: (message: ClientMessage) => boolean;

	constructor(send: (message: ClientMessage) => boolean) {
		this.#send = send;
	}

	/** The listing as last set here, before the room has answered, else as the room has it. */
	get shown(): PublicListing | null {
		return (this.#pending === undefined ? this.current : this.#pending) ?? null;
	}

	/** Lists the room with `listing`, or takes it off the list (null). False while offline. */
	set(listing: PublicListing | null): boolean {
		this.#pending = listing;
		this.refused = undefined;
		return this.#send({ type: 'listing', listing });
	}

	receive(message: ListingMessage): void {
		this.current = message.listing;
		this.refused = message.refused;
		const answered = JSON.stringify(message.listing) === JSON.stringify(this.#pending);
		if (message.refused || answered) this.#pending = undefined;
	}

	/** On every (re)connect: what is still to be sent. */
	resend(): void {
		if (this.#pending !== undefined) this.#send({ type: 'listing', listing: this.#pending });
	}

	clear(): void {
		this.current = this.refused = this.#pending = undefined;
	}
}
