/**
 * Where each party game (core/party) is played: a phone in a room whose host opened one goes
 * to its screen. The room's code rides in the URL hash, which never reaches the server.
 */
import { resolve } from '$app/paths';

const PARTY_PAGES: Record<string, () => string> = {
	'two-rooms': () => resolve('/two-rooms'),
	'secret-hitler': () => resolve('/secret-hitler'),
	avalon: () => resolve('/avalon'),
	'one-night': () => resolve('/one-night'),
	'cheese-thief': () => resolve('/cheese-thief')
};

/** A party game's own screen; none for a kind this build doesn't play. */
export function partyPage(kind: string): string | undefined {
	return Object.hasOwn(PARTY_PAGES, kind) ? PARTY_PAGES[kind]?.() : undefined;
}

/** The screen for a party of `kind` in room `code`; none for a kind this build doesn't play. */
export function partyHref(kind: string, code: string): string | undefined {
	const page = partyPage(kind);
	return page && `${page}#${code}`;
}
