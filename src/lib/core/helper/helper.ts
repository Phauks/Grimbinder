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

/**
 * The models a person chooses between (Trevor, 2026-12-25: "Allow people to choose between GPT
 * and Haiku"), the first being the one they start with: it did best in our test of that day. What
 * each is called where it runs is the server's (worker/helper/adapters/).
 */
export const HELPER_CHOICES = ['gpt', 'haiku'] as const;
export type HelperChoice = (typeof HELPER_CHOICES)[number];

/** The choice in what was stored or sent; the first for anything else. */
export const helperChoice = (raw: unknown): HelperChoice =>
	HELPER_CHOICES.find((choice) => choice === raw) ?? HELPER_CHOICES[0];

/** One thing said, by the person or by the Helper. */
export interface HelperTurn {
	by: 'person' | 'helper';
	text: string;
}

export interface HelperAsk {
	kind: HelperKind;
	/** Who writes it. */
	model: HelperChoice;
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
	/** What was asked for that the app can't do, in the Helper's words; each can be asked of us. */
	missing: string[];
	/** Rules the app has but the Helper didn't write so it can run them, by their names. */
	byHand: string[];
}

/** What the server says about an account's use of it. */
export interface HelperStatus {
	/** False without Pro. */
	allowed: boolean;
	/** Asks left this month. */
	left: number;
}

export type HelperResponse = HelperStatus & {
	answer: HelperAnswer;
	/** The model chosen didn't answer, so the backup wrote this. */
	backup?: true;
};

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

/** A language model: the messages in, its words out. Throws when it doesn't answer (`ModelDeclined` when it won't). */
export interface HelperModel {
	/** Such as `workers-ai/<model>`. */
	readonly model: string;
	complete(messages: readonly ModelMessage[]): Promise<string>;
}

/** Thrown when a model's own safety rules refuse an ask, which no other model is then given. */
export class ModelDeclined extends Error {}

/** The month an ask counts in, in UTC, such as `2026-12`. */
export const helperMonth = (now: number): string => new Date(now).toISOString().slice(0, 7);
