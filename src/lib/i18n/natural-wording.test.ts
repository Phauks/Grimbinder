import { describe, expect, it } from 'vitest';
import { en } from '#lib/i18n/messages/en.ts';

/**
 * Text people see reads as a person would say it (Trevor, 2026-12-24: "I want to make sure
 * sounds like good English"). This catches the phrases that kept coming back; the rest is for
 * whoever writes the text, with the rule in CLAUDE.md.
 */
const STIFF = [
	/** Contractions, as in speech: "couldn't", "isn't", "can't". */
	/\b(?:is|are|was|were|do|does|did|has|have|had|will|would|could|should) not\b/i,
	/\bcannot\b/i,
	/** An error says what failed, or "Something went wrong". */
	/\bthat did(?:n['’]t| not) work\b/i,
	/\bcould(?:n['’]t| not) be \w+ed\b/i,
	/** "This can't be undone." */
	/\bgone for good\b/i,
	/** "ID", not a word of its own. */
	/\bId\b/,
	/\bno id\b/
];

const KEPT = [
	/** The group rules people accept are written out in full. */
	/^join-rules\.text\./,
	/** Fair play notes, in the words Trevor approved. */
	/^show\.fairPlay\./,
	/** The game log's lines, in the words Trevor picked. */
	/^day\.log(?:Execut|Exil)/,
	/** The word "not" is the answer here, or stressed. */
	/^modes\.tests\.option\.isNot$/,
	/^round-designer\.ask\.whenNotNamed$/
];

function words(message: unknown): string {
	return typeof message === 'string' ? message : Object.values(message as object).join(' ');
}

describe('natural wording', () => {
	it('uses contractions and none of the stock phrases', () => {
		const found = Object.entries(en)
			.filter(([key]) => !KEPT.some((kept) => kept.test(key)))
			.filter(([, message]) => STIFF.some((stiff) => stiff.test(words(message))))
			.map(([key, message]) => `${key}: ${words(message)}`);
		expect(found).toEqual([]);
	});
});
