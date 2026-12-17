/**
 * The app's own word lists for the secret word games (Trevor, 2026-12-17: "Our own lists, and
 * typed words"): each a category every player sees, the Imposter too, and the words drawn from
 * it. Written for the app, everyday words only; Trevor approves every list.
 */
import lists from './word-lists.json' with { type: 'json' };

export interface WordList {
	id: string;
	name: string;
	words: readonly string[];
}

export const WORD_LISTS: readonly WordList[] = lists;
