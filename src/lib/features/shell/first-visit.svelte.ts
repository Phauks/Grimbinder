/**
 * Whether nobody has played on this device yet, so Home says how a first game goes in place of
 * lists of None (first-time walkthrough, Trevor 2026-12-23): it knows no name, has joined no
 * room, keeps no game and has no one signed in. Undefined until the saved games are read and the
 * account is known.
 */
import { account } from '#lib/features/account/account.svelte.ts';
import { reportError } from '#lib/features/errors/report.svelte.ts';
import { storytellerGames } from '#lib/features/game/storyteller-games.ts';
import { tablePlays } from '#lib/features/history/table-plays.ts';
import { localTownVisits } from '#lib/features/player/local-town-visits.svelte.ts';
import { savedPlayerName } from '#lib/features/room/room-memory.svelte.ts';
import { recentRooms } from '#lib/features/room/recent-rooms.ts';

/** Call it while Home's screen starts. */
export function firstVisit(): { readonly current: boolean | undefined } {
	const played = recentRooms().length + localTownVisits().length + tablePlays().length > 0;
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
	return {
		get current() {
			if (played || hosted || savedPlayerName() || account.status === 'signed-in') return false;
			return hosted === undefined || account.status === 'checking' ? undefined : true;
		}
	};
}
