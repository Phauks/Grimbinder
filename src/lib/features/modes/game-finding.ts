import { ALL_GAMES } from './game-choice.ts';

/** What New game's list is narrowed to, kept while a phone shows a game's page in its place. */
export interface GameFinding {
	search: string;
	/** One of `categoryOptions`. */
	category: string;
	/** The game chosen as it was narrowed, which it may leave out. */
	over?: string;
}

export const everyGame = (): GameFinding => ({ search: '', category: ALL_GAMES });
