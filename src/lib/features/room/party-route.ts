/**
 * Where each party game (core/party) is played: a phone in a room whose host opened one goes
 * to its screen, its entry's in `modes/table-games.ts`. The room's code rides in the URL hash,
 * which never reaches the server.
 */
import type { PartyPlayerView } from '#lib/core/sync/room-party.ts';
import { electionPage, tableGame } from '#lib/features/modes/table-games.ts';

/**
 * The screen for `party` in room `code`; none for a kind this build doesn't play. A game the
 * room plays from its own file needs no copy on this phone.
 */
export function partyHref(
	party: Pick<PartyPlayerView, 'kind' | 'file'>,
	code: string
): string | undefined {
	const page = party.file ? electionPage(party.kind) : tableGame(party.kind)?.screen();
	return page && `${page}#${code}`;
}
