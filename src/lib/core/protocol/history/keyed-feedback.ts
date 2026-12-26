/**
 * What a key for Game history's Feedback reads (Trevor, 2026-12-26): what players said of the
 * games the account ran. Never who said it, even when they gave their name to the Storyteller:
 * that wasn't given to whatever holds the key. No time either, which could point at someone.
 */
import { parseSavedFeedback, type AccoladeId } from '#lib/core/feedback/index.ts';

/** `GET` with a key. */
export const FEEDBACK_API = '/api/account/history/feedback';

/** One player's. */
export interface KeyedFeedback {
	rating?: number;
	storyteller?: number;
	accolades: AccoladeId[];
	comment?: string;
}
export interface KeyedFeedbackGame {
	feedback: KeyedFeedback[];
}
export interface KeyedFeedbackGames {
	games: KeyedFeedbackGame[];
}

/** One game's feedback document as a key reads it. */
export function keyedFeedback(body: unknown): KeyedFeedbackGame {
	return {
		feedback: parseSavedFeedback(body).map(({ feedback }) => {
			const { rating, storyteller, accolades, comment } = feedback;
			return {
				...(rating === undefined ? {} : { rating }),
				...(storyteller === undefined ? {} : { storyteller }),
				accolades,
				...(comment === undefined ? {} : { comment })
			};
		})
	};
}
