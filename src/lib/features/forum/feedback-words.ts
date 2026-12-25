/**
 * What someone typed in the Feedback window, kept on this device until it is sent (Trevor picked
 * it, 2026-12-25): closing the window or pressing Escape used to lose it. It goes when its writer
 * signs out or another account takes over, so nobody else on a shared device sees it.
 */
import { REQUEST_ASKS, type RequestAsk } from '#lib/core/forum/forum.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:feedback-words';

export interface FeedbackWords {
	ask: RequestAsk;
	title: string;
	text: string;
	contact: string;
}

/** As stored: with the account it was typed in, once that is known. */
type Kept = Partial<Record<keyof FeedbackWords | 'by', unknown>>;

const words = (value: unknown) => (typeof value === 'string' ? value : '');

/** After who is signed in changed: words typed signed out go along to the account signed in to. */
function wordsFollow(user: string | undefined): void {
	const kept = readStored<Kept>(KEY);
	if (!kept || kept.by === user) return;
	writeStored(KEY, kept.by === undefined ? { ...kept, by: user } : undefined);
}
account.onChange((user) => wordsFollow(user?.id));

export function keptWords(): FeedbackWords | undefined {
	// Offline, nobody can have signed out since: they are still their writer's.
	if (account.status === 'signed-in' || account.status === 'signed-out') {
		wordsFollow(account.user?.id);
	}
	const kept = readStored<Kept>(KEY);
	const ask = REQUEST_ASKS.find((each) => each === kept?.ask);
	return (
		ask && {
			ask,
			title: words(kept?.title),
			text: words(kept?.text),
			contact: words(kept?.contact)
		}
	);
}

/** Keeps them; with nothing typed, or once sent, nothing. */
export function keepWords(typed: FeedbackWords | undefined): void {
	const by = account.user?.id ?? readStored<Kept>(KEY)?.by;
	const any = typed && (typed.title || typed.text || typed.contact);
	writeStored(KEY, any ? { ...typed, by } : undefined);
}
