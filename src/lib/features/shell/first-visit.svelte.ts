/**
 * Whether nobody has played on this device yet, so Home offers the tour in place of lists
 * of None (first-time walkthrough, Trevor 2026-12-23 and 2026-12-31): it knows no name, has joined no
 * room, keeps no game and has no one signed in. Undefined until the saved games are read and the
 * account is known, but once only: a device that isn't new is remembered, so Home never opens on the
 * tour there while it looks.
 */
import { account } from '#lib/features/account/account.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { storytellerGames } from '#lib/features/game/storyteller-games.ts';
import { tablePlays } from '#lib/features/history/table-plays.ts';
import { localTownVisits } from '#lib/features/player/local-town-visits.svelte.ts';
import { savedPlayerName } from '#lib/features/room/room-memory.svelte.ts';
import { inSampleFrame } from '#lib/features/room/host-storage.ts';
import { recentRooms } from '#lib/features/room/recent-rooms.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const NOT_NEW = 'grim-games:not-new:v1';

/** Call it while Home's screen starts. */
export function firstVisit(): { readonly current: boolean | undefined } {
	const known = readStored(NOT_NEW) === true;
	const played = known || recentRooms().length + localTownVisits().length + tablePlays().length > 0;
	let hosted = $state<boolean>();
	$effect(() => {
		if (played) return;
		storytellerGames().then(
			({ all, unreadable }) => (hosted = all.length + unreadable.length > 0),
			(e: unknown) => {
				reportError(e, { area: 'grimoire', notify: false });
				hosted = true;
			}
		);
	});
	const current = $derived.by(() => {
		if (played || hosted || savedPlayerName() || account.status === 'signed-in') return false;
		return hosted === undefined || account.status === 'checking' ? undefined : true;
	});
	// The Features page's frame shares this storage, and its made-up account says nothing of it.
	$effect(() => {
		if (current === false && !known && !inSampleFrame()) writeStored(NOT_NEW, true);
	});
	return {
		get current() {
			return current;
		}
	};
}
