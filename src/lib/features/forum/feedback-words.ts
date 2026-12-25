/**
 * What someone typed in the Feedback window, kept on this device until it is sent (Trevor picked
 * it, 2026-12-25): closing the window or pressing Escape used to lose it.
 */
import { REQUEST_ASKS, type RequestAsk } from '#lib/core/forum/forum.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:feedback-words';

export interface FeedbackWords {
	ask: RequestAsk;
	title: string;
	text: string;
	contact: string;
}

const words = (value: unknown) => (typeof value === 'string' ? value : '');

export function keptWords(): FeedbackWords | undefined {
	const kept = readStored<Partial<Record<keyof FeedbackWords, unknown>>>(KEY);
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
	writeStored(KEY, typed && (typed.title || typed.text || typed.contact) ? typed : undefined);
}
