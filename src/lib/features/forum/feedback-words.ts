/** What someone typed in the Feedback window, kept until it is sent (typed-words.ts). */
import { REQUEST_ASKS, type RequestAsk } from '#lib/core/forum/forum.ts';
import { asWords, typedWords } from './typed-words.ts';

const words = typedWords('grim-games:feedback-words');

export interface FeedbackWords {
	ask: RequestAsk;
	title: string;
	text: string;
	contact: string;
}

export function keptWords(): FeedbackWords | undefined {
	const kept = words.read();
	const ask = REQUEST_ASKS.find((each) => each === kept?.ask);
	return (
		ask && {
			ask,
			title: asWords(kept?.title),
			text: asWords(kept?.text),
			contact: asWords(kept?.contact)
		}
	);
}

/** Keeps them; with nothing typed, or once sent, nothing. */
export function keepWords(typed: FeedbackWords | undefined): void {
	words.keep(typed && (typed.title || typed.text || typed.contact) ? typed : undefined);
}
