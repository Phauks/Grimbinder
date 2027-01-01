import type { SeatId } from '#lib/core/model/index.ts';
import type { ClientMessage, FollowSeen, HostView } from '#lib/core/sync/room.ts';
import { followedSeats } from '#lib/core/sync/room-follow.ts';

/**
 * Whether the Storyteller's room lets spectators join (core/sync/room-spectators.ts, Trevor
 * 2026-12-23). Chosen on New game's Visibility card and in Game settings; a choice made before
 * the room is open is sent once it is, and again whenever the room is back.
 */
export class HostSpectators {
	/** Spectators may join; true until the Storyteller turns it off. */
	allowed = $state(true);
	/** They may follow a player who agrees, in this game (core/sync/room-follow.ts); off at first. */
	mayFollow = $state(false);
	/** Who followed whom this game, and who does now. */
	follows = $state.raw<readonly FollowSeen[]>([]);
	/** The seats someone follows now. */
	readonly followed = $derived<readonly SeatId[]>(followedSeats(this.follows));
	#send: (message: ClientMessage) => boolean;

	constructor(send: (message: ClientMessage) => boolean) {
		this.#send = send;
	}

	/** Lets spectators join, or keeps new ones out; kept for the room when it is offline. */
	set(allow: boolean): void {
		this.allowed = allow;
		this.#send({ type: 'spectators', allow });
	}

	/**
	 * Lets spectators follow a player, or ends it. Only while the room is open: it is that game's,
	 * so it is never sent again to a room that is back.
	 */
	allowFollowing(allow: boolean): void {
		if (this.#send({ type: 'following', allow })) this.mayFollow = allow;
	}

	receive(view: HostView): void {
		this.allowed = !view.noSpectators;
		this.mayFollow = view.followingAllowed === true;
		this.follows = view.follows ?? [];
	}

	/** Tells a room that is back, or new, when spectators are kept out. */
	resend(): void {
		if (!this.allowed) this.#send({ type: 'spectators', allow: false });
	}

	clear(): void {
		this.allowed = true;
		this.mayFollow = false;
		this.follows = [];
	}
}
