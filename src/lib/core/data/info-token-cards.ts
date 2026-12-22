/**
 * Reading info token cards someone made: a Storyteller's own (kept on their device) and the
 * cards of an info token set (`info-token-sets.ts`), with the same checks, so a card reads the
 * same wherever it came from. Shared files are data, never code (Trevor, 2026-12-17).
 */
import { isMadeFont } from './fonts.ts';
import type { CharacterId } from './types.ts';
import { describe, type Issues } from './validate.ts';
import {
	INFO_TOKEN_GROUPS,
	MAX_ASKED_CHARACTERS,
	type InfoToken,
	type InfoTokenAsks,
	type InfoTokenGroup,
	type InfoTokenValue
} from './info-token-format.ts';

/** The longest a card's words may be. */
export const MAX_CARD_TEXT = 200;
/** Answers a card with set choices can have, and how long each may be. */
export const MAX_CHOICES = 8;
export const MAX_CHOICE_TEXT = 40;

/**
 * A card someone made. Beyond the text:
 * - `characterIds`: it belongs to these characters, so it sits under Character-Specific and a
 *   game offers it only while one of them is in play (Trevor, 2026-10-16);
 * - `asks`: what it asks for when shown, each part set on its own (Trevor, 2026-10-18);
 * - `group`: the section it is listed in (Trevor, 2026-12-16: Questions, Actions, Info).
 */
export interface MadeCard extends InfoToken {
	source: 'custom';
	characterIds?: CharacterId[];
	group?: InfoTokenGroup;
}

/** A card in a set, or in a game: always in one of the sections. */
export interface SetCard extends MadeCard {
	group: InfoTokenGroup;
}

/** The most cards a set, or a game of one's own, may hold. */
export const MAX_SET_CARDS = 100;

const isInteger = (value: unknown): value is number => Number.isSafeInteger(value);

/** The answers a choices card offers: trimmed, non-empty, unique, at most MAX_CHOICES. */
export function cleanChoices(options: readonly unknown[]): string[] {
	const clean = options
		.filter((option): option is string => typeof option === 'string')
		.map((option) => option.trim().slice(0, MAX_CHOICE_TEXT))
		.filter((option) => option !== '');
	return [...new Set(clean)].slice(0, MAX_CHOICES);
}

function parseValue(raw: unknown): InfoTokenValue | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { kind, min, max, options } = raw as Record<string, unknown>;
	if (kind === 'text') return { kind };
	if (kind === 'number') {
		const low = isInteger(min) ? min : undefined;
		const high = isInteger(max) && (low === undefined || max >= low) ? max : undefined;
		return {
			kind,
			...(low !== undefined ? { min: low } : {}),
			...(high !== undefined ? { max: high } : {})
		};
	}
	if (kind === 'choices' && Array.isArray(options)) {
		const clean = cleanChoices(options);
		// One answer is no choice; it would only ever show that answer.
		return clean.length >= 2 ? { kind, options: clean } : undefined;
	}
	return undefined;
}

/** What a card asks for, dropping anything it can't be; undefined for nothing. */
export function parseAsks(raw: unknown): InfoTokenAsks | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { characters, value, exactly, fewest, notInPlay } = raw as Record<string, unknown>;
	const count =
		isInteger(characters) && characters > 0
			? Math.min(characters, MAX_ASKED_CHARACTERS)
			: undefined;
	const parsed = parseValue(value);
	if (count === undefined && parsed === undefined) return undefined;
	return {
		...(count !== undefined ? { characters: count } : {}),
		// Both only mean something with characters to choose.
		...(count !== undefined && exactly === true ? { exactly: true } : {}),
		// A range's lowest: only between 1 and the most, and never with "exactly".
		...(count !== undefined && exactly !== true && isInteger(fewest) && fewest > 1 && fewest < count
			? { fewest }
			: {}),
		...(count !== undefined && notInPlay === true ? { notInPlay: true } : {}),
		...(parsed !== undefined ? { value: parsed } : {})
	};
}

/** A section's id, when `value` is one. */
export const readGroup = (value: unknown): InfoTokenGroup | undefined =>
	INFO_TOKEN_GROUPS.find((group) => group === value);

/**
 * One card as made, its parts checked and anything it can't hold dropped; undefined when it
 * has no id or no words.
 */
export function readCard(raw: unknown): MadeCard | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { id, text, characterIds, asks, answerOnly, group, font } = raw as Record<string, unknown>;
	if (typeof id !== 'string' || id === '' || typeof text !== 'string' || !text.trim()) {
		return undefined;
	}
	const parsed = parseAsks(asks);
	const section = readGroup(group);
	const owners = Array.isArray(characterIds)
		? [...new Set(characterIds.filter((c): c is string => typeof c === 'string' && c !== ''))]
		: [];
	return {
		id,
		text: text.slice(0, MAX_CARD_TEXT),
		source: 'custom',
		...(parsed ? { asks: parsed } : {}),
		// Only with something to fill in.
		...(parsed?.value && answerOnly === true ? { answerOnly: true as const } : {}),
		...(owners.length ? { characterIds: owners } : {}),
		...(section ? { group: section } : {}),
		// A font this build doesn't have is left out: the card shows in the reader's own.
		...(isMadeFont('heading', font) ? { font } : {})
	};
}

/**
 * The cards a game holds, each checked as a set's cards are: with an id of its own, words and a
 * section. Every problem is added under `path`; a card with one is left out.
 */
export function readCards(raw: unknown, path: string, issues: Issues): SetCard[] {
	if (raw === undefined) return [];
	if (!Array.isArray(raw)) {
		issues.add(path, `expected a list, got ${describe(raw)}`);
		return [];
	}
	if (raw.length > MAX_SET_CARDS) issues.add(path, `holds more than ${MAX_SET_CARDS} cards`);
	const cards: SetCard[] = [];
	raw.slice(0, MAX_SET_CARDS).forEach((item, i) => {
		const card = readCard(item);
		if (!card) issues.add(`${path}[${i}]`, 'needs an id and its words (text)');
		else if (!card.group)
			issues.add(`${path}[${i}].group`, `must be one of ${INFO_TOKEN_GROUPS.join(', ')}`);
		else if (cards.some((c) => c.id === card.id))
			issues.add(`${path}[${i}].id`, `names ${card.id} twice`);
		else cards.push(card as SetCard);
	});
	return cards;
}

/** A card as a file holds it: only the parts it has. */
export function cardFile(card: MadeCard): Record<string, unknown> {
	return {
		id: card.id,
		text: card.text,
		...(card.group ? { group: card.group } : {}),
		...(card.font ? { font: card.font } : {}),
		...(card.asks ? { asks: card.asks } : {}),
		...(card.answerOnly ? { answerOnly: true } : {}),
		...(card.characterIds?.length ? { characterIds: [...card.characterIds] } : {})
	};
}
