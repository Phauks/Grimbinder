/**
 * How this device set the Room up last (Trevor, 2026-12-22): where its people are, and whether
 * an online game seats them at random. Kept in this browser only.
 */
import { ROOM_PLACES, type RoomPlace } from '#lib/core/sync/room-lobby.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:room-setup:v1';

/** In person, with no phones, needs no room at all; the others are the room's own places. */
export const LOCATIONS = ['person', ...ROOM_PLACES] as const;
export type Location = 'person' | RoomPlace;

interface RoomSetup {
	place: Location;
	/** In person, whether players bring their own devices: kept while Online, which needs them. */
	ownDevices: boolean;
	/** Online, a new game seats the people in the room in a random order. */
	random: boolean;
}

/** Online until told otherwise: the Room is a place to talk before any game. */
const DEFAULTS: RoomSetup = { place: 'online', ownDevices: true, random: true };

function parse(raw: unknown): RoomSetup {
	const stored = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
	return {
		place: LOCATIONS.find((place) => place === stored.place) ?? DEFAULTS.place,
		ownDevices: stored.ownDevices !== false,
		random: stored.random !== false
	};
}

class RoomSetupState {
	#current = $state<RoomSetup>(readParsed(KEY, parse));

	get current(): RoomSetup {
		return this.#current;
	}

	update(patch: Partial<RoomSetup>): void {
		this.#current = { ...this.#current, ...patch };
		writeStored(KEY, this.#current);
	}
}

export const roomSetup = new RoomSetupState();
