/**
 * Where a phone in a room belongs: the Room while its people wait for a game (room-lobby.ts), a
 * party game's own screen (core/party; its entry's in `modes/table-games.ts`), or the player
 * screen of a game with a board. The room's code rides in the URL hash where it can, which never
 * reaches the server.
 */
import { resolve } from '$app/paths';
import type { PlayerView } from '#lib/core/sync/room.ts';
import { tableGame } from '#lib/features/modes/table-games.ts';

/** A party game's own screen; none for a kind this build doesn't play. */
export const partyPage = (kind: string): string | undefined => tableGame(kind)?.screen();

/** The screen for a party of `kind` in room `code`; none for a kind this build doesn't play. */
export function partyHref(kind: string, code: string): string | undefined {
	const page = partyPage(kind);
	return page && `${page}#${code}`;
}

/** The Room, for a phone in room `code`. */
export const roomHref = (code: string): string => `${resolve('/room')}#${code}`;

/**
 * Where a phone with this view of room `code` belongs. One seated in a game that has ended
 * keeps its end (the grimoire, the feedback) while the others gather in the Room again.
 */
export function roomPlace(view: PlayerView, code: string): string {
	const party = view.party && partyHref(view.party.kind, code);
	if (party) return party;
	if (view.lobby?.open && !(view.ended && view.me.seatId)) return roomHref(code);
	return resolve('/join/[code]', { code });
}
