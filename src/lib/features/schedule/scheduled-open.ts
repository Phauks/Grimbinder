/**
 * Opening a scheduled game (plan M117): its host's "Open the game" goes to New game with the
 * game's id in the URL hash (never a query string, which the Worker's logs keep), and the game
 * started there opens this device's room and tells the scheduled game its code, which reaches
 * everyone going.
 */
import { resolve } from '$app/paths';
import type { ResolvedPathname } from '$app/types';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { withRoomHost } from '#lib/features/room/host-later.ts';
import { scheduleApi } from './schedule-api.ts';

const HASH = /^#scheduled=([a-z0-9]{10})$/;

/** New game, to open the scheduled game `id`. */
export const scheduledNewGameHref = (id: string) =>
	`${resolve('/new-game')}#scheduled=${id}` as ResolvedPathname;

/** The scheduled game New game was opened for, taking it out of the address. */
export function takeScheduledHash(): string | undefined {
	const id = location.hash.match(HASH)?.[1];
	if (id) history.replaceState(history.state, '', location.pathname + location.search);
	return id;
}

/** As the game starts: opens the room, then gives its code to the scheduled game. */
export function openScheduled(id: string): void {
	void withRoomHost(async (host) => {
		// This device's room, opening one if it has none.
		if (!host.code) await host.open();
		if (host.code) await scheduleApi.open(id, host.code);
	}).catch((e: unknown) => reportError(e, { area: 'friends', notify: false }));
}
