/**
 * The Helper (Trevor, 2026-12-23: "built in AI model which only uses info from the app to help
 * people build the characters and games they want"): what a person asks, what comes back, and the
 * one thing a language model has to do for it. Which model that is stays behind `HelperModel`
 * (worker/helper/adapters/), so it can be swapped without touching anything here.
 *
 * It only knows what `instructions.ts` writes out of the app's own parts, and a draft reaches a
 * person only when the app's own readers accept it (`read-answer.ts`).
 */

import type { Ruleset } from '#lib/core/data/ruleset/types.ts';

export const HELPER_API = '/api/helper';

export type HelperKind = 'character' | 'game';

/** One thing said, by the person or by the Helper. */
export interface HelperTurn {
	by: 'person' | 'helper';
	text: string;
}

export interface HelperAsk {
	kind: HelperKind;
	/** The game a character is for: its id when the app has it, else the game itself, whole. */
	game?: string | Ruleset;
	/** Oldest first; the last is the person's. */
	turns: HelperTurn[];
	/** What is being changed: a character's script entry, or a game file. */
	draft?: Record<string, unknown>;
}

export interface HelperAnswer {
	reply: string;
	/** A character's script entry or a whole game's file, which the app reads. */
	draft?: Record<string, unknown>;
	/** What was asked for that the app can't run, in the Helper's words. */
	byHand: string[];
}

/** What the server says about an account's use of it. */
export interface HelperStatus {
	/** False without Pro. */
	allowed: boolean;
	/** Asks left this month. */
	left: number;
}

export type HelperResponse = HelperStatus & { answer: HelperAnswer };

/** The most of a conversation sent, so one long talk never costs more than another. */
export const HELPER_LIMITS = {
	/** One message, in characters. */
	text: 1500,
	turns: 8,
	/** The draft being changed, as JSON. */
	draft: 24_000,
	/** A game from the Library that a character is for, as JSON. */
	game: 16_000
} as const;

export interface ModelMessage {
	role: 'system' | 'user' | 'assistant';
	content: string;
}

/** A language model: the messages in, its words out. Throws when it doesn't answer. */
export interface HelperModel {
	/** Such as `workers-ai/<model>`. */
	readonly model: string;
	complete(messages: readonly ModelMessage[]): Promise<string>;
}

/** The month an ask counts in, in UTC, such as `2026-12`. */
export const helperMonth = (now: number): string => new Date(now).toISOString().slice(0, 7);
