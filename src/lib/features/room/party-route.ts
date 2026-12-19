/**
 * Where each party game (core/party) is played: a phone in a room whose host opened one goes
 * to its screen, its entry's in `modes/table-games.ts`. The room's code rides in the URL hash,
 * which never reaches the server.
 */
import { tableGame } from '#lib/features/modes/table-games.ts';

/** A party game's own screen; none for a kind this build doesn't play. */
export const partyPage = (kind: string): string | undefined => tableGame(kind)?.screen();

/** The screen for a party of `kind` in room `code`; none for a kind this build doesn't play. */
export function partyHref(kind: string, code: string): string | undefined {
	const page = partyPage(kind);
	return page && `${page}#${code}`;
}
