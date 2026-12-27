/**
 * The word by the name of someone who supports the app or has Pro (Trevor, 2026-12-25: "Supporter
 * is better, find way to implement in game. Since heart by name is easy to replicate"), or that a
 * code from an admin gave them, such as "Founder" (plan M216). The app draws it outside the name,
 * and only the server says who has which: a device just asks for its own to be shown.
 */
import { plainText } from '#lib/core/workshop/plain-text.ts';

export type PlanMark = 'supporter' | 'pro' | `word:${string}`;

/** What a device asks to show: `true` for Supporter or Pro, or a word a code gave its owner. */
export type MarkAsked = true | string;

/** Short enough for the band over a seat. */
export const MAX_MARK_WORD = 16;

/** A code's word; undefined when it can't be one. */
export const parseMarkWord = (raw: unknown): string | undefined =>
	plainText(raw, MAX_MARK_WORD)?.replace(/\s+/g, ' ') || undefined;
export const parseMarkAsked = (raw: unknown): MarkAsked | undefined =>
	raw === true ? true : parseMarkWord(raw);

export const wordMark = (word: string): PlanMark => `word:${word}`;
/** The word of a mark a code gave; undefined for Supporter and Pro. */
export const markWord = (mark: PlanMark): string | undefined =>
	mark.startsWith('word:') ? mark.slice(5) : undefined;
