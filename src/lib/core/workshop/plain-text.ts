/**
 * Characters that change how text reads without showing: direction overrides and isolates,
 * and zero-width ones. A name with them could pass for another item's or another author's
 * (security review W8, 2026-12-18), so text people publish never keeps them.
 */
const HIDDEN_CHARACTERS = /[\u061c\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;

/** Plain text of at most `max` characters, without hidden characters, trimmed; undefined when it isn't text. */
export function plainText(value: unknown, max: number): string | undefined {
	if (typeof value !== 'string') return undefined;
	const trimmed = value.replace(HIDDEN_CHARACTERS, '').trim();
	return trimmed.length <= max ? trimmed : undefined;
}
