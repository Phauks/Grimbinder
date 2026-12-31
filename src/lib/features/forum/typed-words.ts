/**
 * What someone typed in the forum, kept on this device until it is sent: closing a window or
 * leaving a page used to lose it (Trevor picked it for Feedback, 2026-12-25, and for posts and
 * replies, 2026-12-31). It goes when its writer signs out or another account takes over, so nobody
 * else on a shared device sees it.
 */
import { account } from '#lib/features/account/account.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

/** As stored: with the account it was typed in, once that is known. */
type Kept = Record<string, unknown> & { by?: unknown };

export interface TypedWords {
	/** Undefined with nothing kept, or nothing of this account's. */
	read(): Record<string, unknown> | undefined;
	/** Keeps them in place of what was there; undefined leaves nothing. */
	keep(words: object | undefined): void;
}

/** The words kept under one key. Make it once, as its file loads. */
export function typedWords(key: string): TypedWords {
	/** After who is signed in changed: words typed signed out go along to the account signed in to. */
	function follow(user: string | undefined): void {
		const kept = readStored<Kept>(key);
		if (!kept || kept.by === user) return;
		writeStored(key, kept.by === undefined ? { ...kept, by: user } : undefined);
	}
	account.onChange((user) => follow(user?.id));
	return {
		read() {
			// Offline, nobody can have signed out since: they are still their writer's.
			if (account.status === 'signed-in' || account.status === 'signed-out') {
				follow(account.user?.id);
			}
			return readStored<Kept>(key) ?? undefined;
		},
		keep(words) {
			const by = account.user?.id ?? readStored<Kept>(key)?.by;
			writeStored(key, words && { ...words, by });
		}
	};
}

/** A stored value as text; '' for anything else. */
export const asWords = (value: unknown) => (typeof value === 'string' ? value : '');
