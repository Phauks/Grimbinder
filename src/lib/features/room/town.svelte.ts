/**
 * A Public Town display (Trevor, 2026-10-26): a tablet in the middle of the table that shows
 * the town as everyone there knows it, and nothing else. It joins with the room's code alone,
 * as a phone does, but is no member: the room sends it only the public table and the script
 * (`TownView`). It sends only how it draws the board, for the Storyteller's Players, which
 * lists it by this device's own key (room-towns.ts, Trevor 2026-12-18).
 *
 * An admin watching from Live games (plan J31) uses the same view over the admins' route,
 * unseen, and also gets the whole grimoire while the room has it.
 */
import type { Script } from '#lib/core/data/index.ts';
import { liveGamePath } from '#lib/core/sync/live-games.ts';
import { withPictures } from '#lib/core/sync/grimoire-pictures.ts';
import type { ClientMessage, SharedGrimoire, TownView } from '#lib/core/sync/room.ts';
import { parseTownSound } from '#lib/core/sync/room-sound.ts';
import { ROOM_PROTOCOL } from '#lib/core/sync/room-version.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';
import { RoomSounds } from '#lib/features/sound/room-sounds.svelte.ts';
import { ownHostKey } from './host-storage.ts';
import { randomKey, RoomSocket } from './room-socket.svelte.ts';

const KEY_STORE = 'grim-games-room-town';

/** This device's key as a Public Town, kept apart from its key as a phone, so it is listed once. */
function townKey(): string {
	const stored = readStored<{ key: string }>(KEY_STORE);
	if (stored?.key) return stored.key;
	const key = randomKey();
	writeStored(KEY_STORE, { key });
	return key;
}

export class RoomTown {
	view = $state.raw<TownView>();
	/** The game's script, once the Storyteller's device has sent it. */
	script = $state.raw<Script>();
	/** An admin's only: the whole grimoire, while the room has it. */
	grimoire = $state.raw<SharedGrimoire>();
	/** The finished grimoire the Storyteller shared at game end (plan R5), as phones get it. */
	revealed = $state.raw<{ gameId: string; grimoire: SharedGrimoire }>();
	readonly #socket: RoomSocket;
	/**
	 * The Storyteller's sounds, when Play on includes Town Square (plan U10); never for an
	 * admin watching.
	 */
	readonly #sounds: RoomSounds | undefined;
	/** Said again on every reconnect, with how the board is drawn now. */
	readonly #hello: Extract<ClientMessage, { type: 'hello' }>;

	/** `shape`: the board is drawn in the Storyteller's shape, not filling the screen. */
	constructor(code: string, admin = false, shape = false) {
		this.#sounds = admin ? undefined : new RoomSounds('town');
		// An admin's hello goes over the admins' route, which lists nothing.
		this.#hello = {
			type: 'hello',
			role: 'town',
			key: admin ? randomKey() : townKey(),
			protocol: ROOM_PROTOCOL,
			shape,
			...(admin ? {} : ownHostKey(code))
		};
		this.#socket = new RoomSocket(
			code,
			this.#hello,
			(m) => {
				if (m.type === 'town-view') {
					this.view = m;
					this.#sounds?.offer(code, m.soundPacks ?? []);
					this.#sounds?.follow(m.public);
					// The game runs again, or a new one began: the finished grimoire goes.
					if (!m.ended) this.revealed = undefined;
				} else if (m.type === 'reveal') {
					const grimoire = withPictures(m.grimoire, this.script, true);
					this.revealed = { gameId: m.gameId, grimoire };
				} else if (m.type === 'unreveal') {
					if (this.revealed?.gameId === m.gameId) this.revealed = undefined;
				} else if (m.type === 'script') this.script = m.script;
				else if (m.type === 'grimoire' && admin) this.grimoire = m.grimoire;
				else if (m.type === 'town-sound') {
					const command = parseTownSound(m);
					if (command) this.#sounds?.hear(command);
				}
			},
			// The last grimoire stays through a reconnect (a deploy restarts the room) until the
			// Storyteller's device sends a new one, so Live games doesn't flash to the town.
			undefined,
			admin ? liveGamePath(code) : undefined
		);
	}

	/** Tells the Storyteller's Players how this display draws the board now. */
	setShape(on: boolean): void {
		if (this.#hello.shape === on) return;
		this.#hello.shape = on;
		this.#socket.send({ type: 'town-shape', on });
	}

	get status() {
		return this.#socket.status;
	}

	get refusedReason() {
		return this.#socket.refusedReason;
	}

	stop(): void {
		this.#socket.stop();
		this.#sounds?.stop();
	}
}
