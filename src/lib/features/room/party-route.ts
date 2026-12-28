/**
 * Where a phone in a room belongs: the Room while its people wait for a game (room-lobby.ts) or
 * the open table in it, a party game's own screen (core/party; its entry's in `modes/table-games.ts`), or the player
 * screen of a game with a board. The room's code rides in the URL hash where it can, which never
 * reaches the server. The games download when a phone first has one to go to: Home and Join
 * game ask this, and most visits have none.
 */
import { resolve } from '$app/paths';
import type { PartyPlayerView } from '#lib/core/sync/room-party.ts';
import type { PlayerView } from '#lib/core/sync/room.ts';

/**
 * The screen for `party` in room `code`; none for a kind this build doesn't play. The room sends
 * the game's file, so this phone needs no copy.
 */
export async function partyHref(
	party: Pick<PartyPlayerView, 'kind' | 'file'>,
	code: string
): Promise<string | undefined> {
	const { ownGamePage } = await import('#lib/features/modes/table-games.ts');
	const page = ownGamePage(party.kind, party.file);
	return page && `${page}#${code}`;
}

/** The open table standing in room `code` (room-table.ts). */
const tableHref = (code: string): string => `${resolve('/open-table')}#${code}`;

/** The Room, for a phone in room `code`. */
export const roomHref = (code: string): string => `${resolve('/room')}#${code}`;

/**
 * Where a phone with this view of room `code` belongs. One seated in a game that has ended
 * keeps its end (the grimoire, the feedback) while the others gather in the Room again.
 */
export async function roomPlace(view: PlayerView, code: string): Promise<string> {
	const party = view.party && (await partyHref(view.party, code));
	if (party) return party;
	if (view.lobby?.open && !(view.ended && view.me.seatId))
		return view.lobby.table ? tableHref(code) : roomHref(code);
	return resolve('/join/[code]', { code });
}
