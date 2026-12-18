/**
 * Rules terms marked in the game text the app shows: ability text, night text, jinx text and
 * our pre-day reminders. A test checks every term occurs in that text.
 *
 * The terms and their definitions are the game's rulebook (`data/ruleset/parts/rulebook.ts`),
 * in our own words (Trevor, 2026-12-17: "replace with bundled rulebook"), not the BotC wiki.
 * Each term is marked at its first use in a block; tapping it shows its definition.
 */
import { BOTC } from '#lib/core/data/ruleset/botc.ts';

export interface GlossaryTerm {
	id: string;
	/** The term as the rulebook names it. */
	term: string;
	/** Words in game text that mean this term, lower case. `term` is matched too. */
	variants: readonly string[];
	/** Its definition. */
	text: string;
}

export const GLOSSARY: readonly GlossaryTerm[] = BOTC.rulebook.map((entry) => ({
	id: entry.id,
	term: entry.term,
	variants: entry.variants ?? [],
	text: entry.text
}));

/** A term by its id. */
export const glossaryTerm = (id: string): GlossaryTerm | undefined =>
	GLOSSARY.find((term) => term.id === id);

export type GlossarySegment =
	{ kind: 'text'; text: string } | { kind: 'term'; text: string; term: GlossaryTerm };

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Every spelling, longest first, so "not in play" wins over "in play". */
const SPELLINGS = new Map<string, GlossaryTerm>();
for (const term of GLOSSARY) {
	for (const spelling of [term.term, ...term.variants]) SPELLINGS.set(spelling.toLowerCase(), term);
}
const ORDERED = [...SPELLINGS.keys()].sort((a, b) => b.length - a.length);
// Whole words only: no letter, digit, apostrophe or hyphen on either side.
const PATTERN = new RegExp(
	`(?<![\\p{L}\\p{N}_'’-])(?:${ORDERED.map(escape).join('|')})(?![\\p{L}\\p{N}_-])`,
	'giu'
);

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
	let at = 0;
	for (const match of text.matchAll(PATTERN)) {
		const start = match.index;
		const end = start + match[0].length;
		if (blocked.some(([a, b]) => start < b && end > a)) continue;
		const term = SPELLINGS.get(match[0].toLowerCase());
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
