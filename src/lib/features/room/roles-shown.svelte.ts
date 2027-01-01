import type { SeatId } from '#lib/core/model/index.ts';
import type { SeatRole } from '#lib/core/sync/seat-roles.ts';
import { hostRoom, type StoredRoom } from './host-storage.ts';

/** How long players may see their character once shown (Trevor, 2026-10-28: "1 minute"). */
export const ROLES_SHOWN_MS = 60_000;

/** The seats' characters the room was last sent, and which of their players may see theirs. */
export interface SentRoles {
	gameId: string;
	show: boolean;
	roles: Record<SeatId, SeatRole>;
	open: SeatId[];
	until?: number;
}

/** What the room is sent of `roles`: the characters only while someone may see theirs. */
export function rolesMessage({ gameId, show, roles, open, until }: SentRoles) {
	return {
		type: 'roles',
		gameId,
		show,
		...(show || open.length ? { roles } : {}),
		...(open.length ? { open } : {}),
		...(until !== undefined ? { until } : {})
	} as const;
}

/**
 * The game whose players may see their own character on their phone (Trevor, 2026-10-26:
 * "can turn on and off when ppl can see it"). Off until turned on, and per game. It turns
 * itself off ROLES_SHOWN_MS later (Trevor, 2026-10-28: "See character should only be
 * available for 1 minute, then turn off"), and a reload keeps the same minute.
 */
export class RolesShown {
	gameId = $state<string>();
	/** The last game whose players were shown theirs, their minute over or not. */
	shownFor = $state<string>();
	/** When it turns itself off (epoch ms), for the Storyteller's countdown. */
	until = $state<number>();
	#timer: ReturnType<typeof setTimeout> | undefined;

	/** Picks up a minute still running in the stored room. */
	restore(stored: StoredRoom): void {
		this.shownFor = stored.rolesShownFor;
		const left = (stored.rolesShownUntil ?? 0) - Date.now();
		if (stored.rolesShown && left > 0) this.#show(stored.rolesShown, left);
	}

	/** Lets game `gameId`'s players see their characters for a minute, or hides them. */
	set(gameId: string | undefined): void {
		const until = Date.now() + ROLES_SHOWN_MS;
		if (gameId) this.#show(gameId, ROLES_SHOWN_MS);
		else this.stop();
		const stored = hostRoom.read();
		if (!stored) return;
		const { rolesShown: _old, rolesShownUntil: _until, ...rest } = stored;
		void [_old, _until];
		hostRoom.write(
			gameId ? { ...rest, rolesShown: gameId, rolesShownFor: gameId, rolesShownUntil: until } : rest
		);
	}

	/** Another Storyteller showed them, for the `ms` that are left of their minute, or hid them. */
	goOn(gameId: string, ms: number | undefined): void {
		if (ms !== undefined && ms > 0) this.#show(gameId, ms);
		else this.stop();
	}

	/** Hides them, without touching what the device stores (the room is being forgotten). */
	stop(): void {
		clearTimeout(this.#timer);
		this.gameId = undefined;
		this.until = undefined;
	}

	#show(gameId: string, ms: number): void {
		clearTimeout(this.#timer);
		this.gameId = gameId;
		this.shownFor = gameId;
		this.until = Date.now() + ms;
		this.#timer = setTimeout(() => {
			if (this.gameId === gameId) this.set(undefined);
		}, ms);
	}
}
