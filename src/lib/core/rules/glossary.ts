/**
 * Rules terms marked in the game text the app shows: ability text, night text, jinx text and
 * our pre-day reminders. A test checks every term occurs in that text.
 *
 * The terms and their definitions are the game's rulebook (`data/ruleset/parts/rulebook.ts`),
 * in our own words (Trevor, 2026-12-17: "replace with bundled rulebook"), not the BotC wiki.
 * Each term is marked at its first use in a block; tapping it shows its definition.
 */
import { MAIN_GAME } from '#lib/core/data/ruleset/main-game.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';

export interface GlossaryTerm {
	id: string;
	/** The term as the rulebook names it. */
	term: string;
	/** Words in game text that mean this term, lower case. `term` is matched too. */
	variants: readonly string[];
	/** Its definition. */
	text: string;
}

export type GlossarySegment =
	{ kind: 'text'; text: string } | { kind: 'term'; text: string; term: GlossaryTerm };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** One game's rulebook, ready to mark text with. */
interface Glossary {
	terms: readonly GlossaryTerm[];
	/** Each spelling, lower case, to its term. */
	spellings: ReadonlyMap<string, GlossaryTerm>;
	/** Every spelling, longest first, so "not in play" wins over "in play"; none for no terms. */
	pattern?: RegExp;
}

/** Each game's glossary, made the first time its text is marked. */
const GLOSSARIES = new WeakMap<Ruleset, Glossary>();

function glossaryOf(ruleset: Ruleset): Glossary {
	let glossary = GLOSSARIES.get(ruleset);
	if (glossary) return glossary;
	const terms = ruleset.rulebook.map((entry) => ({
		id: entry.id,
		term: entry.term,
		variants: entry.variants ?? [],
		text: entry.text
	}));
	const spellings = new Map<string, GlossaryTerm>();
	for (const term of terms) {
		for (const spelling of [term.term, ...term.variants]) {
			spellings.set(spelling.toLowerCase(), term);
		}
	}
	const ordered = [...spellings.keys()].sort((a, b) => b.length - a.length);
	glossary = {
		terms,
		spellings,
		// Whole words only: no letter, digit, apostrophe or hyphen on either side.
		...(ordered.length
			? {
					pattern: new RegExp(
						`(?<![\\p{L}\\p{N}_'’-])(?:${ordered.map(escape).join('|')})(?![\\p{L}\\p{N}_-])`,
						'giu'
					)
				}
			: {})
	};
	GLOSSARIES.set(ruleset, glossary);
	return glossary;
}

/**
 * A game's rulebook terms (Trevor, 2026-12-18: "fix glossary"): each game marks its own, and a
 * game with no rulebook marks none, rather than Blood on the Clocktower's.
 */
export function rulebookTerms(ruleset: Ruleset = MAIN_GAME): readonly GlossaryTerm[] {
	return glossaryOf(ruleset).terms;
}

/** A term of the game's rulebook, by its id. */
export const glossaryTerm = (id: string, ruleset: Ruleset = MAIN_GAME): GlossaryTerm | undefined =>
	rulebookTerms(ruleset).find((term) => term.id === id);

/**
 * What a type's characters are for (Trevor, 2026-12-23: the Character builder shows it, "Set from
 * game setting"): the type's own `about`, else the rulebook's entry with the type's id.
 */
export const typeAbout = (ruleset: Ruleset, type: string): string | undefined =>
	ruleset.types.find((t) => t.id === type)?.about ?? glossaryTerm(type, ruleset)?.text;

const NAME_PATTERNS = new Map<string, RegExp>();
function namePattern(name: string): RegExp {
	let re = NAME_PATTERNS.get(name);
	if (!re) {
		re = new RegExp(`(?<![\\p{L}\\p{N}_'’-])${escape(name)}(?![\\p{L}\\p{N}_-])`, 'gu');
		NAME_PATTERNS.set(name, re);
	}
	return re;
}

export interface GlossaryOptions {
	/**
	 * Names that are never marked (character names: "the Drunk" is a character, not the
	 * drunk state). Matched whole-word and case-sensitively.
	 */
	exclude?: readonly string[];
	/**
	 * Terms already marked earlier in the same block. Each term is marked at its first use
	 * only; pass the same set for every piece of one block. Updated in place.
	 */
	seen?: Set<string>;
	/** The game whose rulebook marks the text; Blood on the Clocktower's when not given. */
	ruleset?: Ruleset;
}

/**
 * Splits text into plain runs and Glossary terms. Matching is case-insensitive and on
 * whole words; each term is marked the first time it appears (per `seen`), and matches
 * never overlap.
 */
export function glossarySegments(text: string, options: GlossaryOptions = {}): GlossarySegment[] {
	const seen = options.seen ?? new Set<string>();
	const blocked: [number, number][] = [];
	for (const name of options.exclude ?? []) {
		// A cheap substring test first: most blocks name no character.
		if (!name || !text.includes(name)) continue;
		for (const m of text.matchAll(namePattern(name))) {
			blocked.push([m.index, m.index + m[0].length]);
		}
	}

	const out: GlossarySegment[] = [];
	const { spellings, pattern } = glossaryOf(options.ruleset ?? MAIN_GAME);
	if (!pattern) return text ? [{ kind: 'text', text }] : [];
	let at = 0;
	for (const match of text.matchAll(pattern)) {
		const start = match.index;
		const end = start + match[0].length;
		if (blocked.some(([a, b]) => start < b && end > a)) continue;
		const term = spellings.get(match[0].toLowerCase());
		if (!term || seen.has(term.id)) continue;
		seen.add(term.id);
		if (start > at) out.push({ kind: 'text', text: text.slice(at, start) });
		out.push({ kind: 'term', text: match[0], term });
		at = end;
	}
	if (at < text.length) out.push({ kind: 'text', text: text.slice(at) });
	return out;
}

/**
 * Marks the pieces of one block (text split around tokens or badges) together, so each
 * term is marked at its first use in the whole block.
 */
export function glossaryBlock(
	texts: readonly string[],
	options: Omit<GlossaryOptions, 'seen'> & {
		/**
		 * Term ids never marked in this block: the entry being read, whose own name would only
		 * link back to itself (Trevor, 2026-10-16: "that is cyclical").
		 */
		skip?: readonly string[];
	} = {}
): GlossarySegment[][] {
	const { skip = [], ...rest } = options;
	const seen = new Set<string>(skip);
	return texts.map((text) => glossarySegments(text, { ...rest, seen }));
}
