import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';

/**
 * No Blood on the Clocktower content comes with the app (Trevor, 2026-12-27), so text people see
 * takes a game's words from the game: `{Board}`, `{overrides}`, `{demon_one}` and the rest
 * (`core/data/ruleset/type-text.ts`, `term-words.ts`), never Clocktower's own.
 */
const CLOCKTOWER =
	/\b(?:grimoires?|jinx(?:es|ed)?|townsfolk|outsiders?|minions?|demons?|travellers?|fabled|loric|madness|clocktower|trouble brewing|bad moon rising|sects & violets)\b/i;

/** Other makers' things, by their own names, and our own look called Grimoire. */
const NAMED_BY_OTHERS: readonly RegExp[] = [];

function words(message: unknown): string {
	const said = typeof message === 'string' ? message : Object.values(message as object).join(' ');
	// A placeholder is the game's word, not ours.
	return said.replace(/\{[^}]*\}/g, '');
}

describe('words people see', () => {
	it('are never Clocktower’s own', () => {
		const found = Object.entries(en)
			.filter(([key]) => !NAMED_BY_OTHERS.some((about) => about.test(key)))
			.filter(([, message]) => CLOCKTOWER.test(words(message)))
			.map(([key, message]) => `${key}: ${words(message)}`);
		expect(found).toEqual([]);
	});
});
