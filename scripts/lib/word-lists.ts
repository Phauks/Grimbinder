/**
 * The word list generator's pure parts (Trevor, 2026-12-18: "Yes, build it with all fixes"):
 * reading WordNet, tidying a word, and ranking candidates by how many people read their
 * English Wikipedia article. `scripts/word-lists.ts` does the fetching and writing.
 */

/** A WordNet noun synset: its words, and the synsets directly under it. */
export interface Synset {
	words: string[];
	under: string[];
}

/**
 * WordNet's `data.noun`: every synset by its offset, with its hyponyms and instances. The
 * format is WordNet's own, documented in its wndb(5) manual page.
 */
export function readSynsets(dataNoun: string): Map<string, Synset> {
	const synsets = new Map<string, Synset>();
	for (const line of dataNoun.split('\n')) {
		if (!line || line.startsWith('  ')) continue;
		const fields = line.split(' | ')[0].split(' ');
		const count = parseInt(fields[3], 16);
		const words = Array.from({ length: count }, (_, i) => fields[4 + i * 2]);
		let at = 4 + count * 2;
		const pointers = Number(fields[at]);
		const under: string[] = [];
		for (let i = 0; i < pointers; i++, at += 4) {
			const [symbol, offset, pos] = [fields[at + 1], fields[at + 2], fields[at + 3]];
			if ((symbol === '~' || symbol === '~i') && pos === 'n') under.push(offset);
		}
		synsets.set(fields[0], { words, under });
	}
	return synsets;
}

/** WordNet's `index.noun`: each lemma's synsets, most common sense first. */
export function readSenses(indexNoun: string): Map<string, string[]> {
	const senses = new Map<string, string[]>();
	for (const line of indexNoun.split('\n')) {
		if (!line || line.startsWith('  ')) continue;
		const fields = line.trim().split(' ');
		const pointers = Number(fields[3]);
		const count = Number(fields[2]);
		const start = 4 + pointers + 2;
		senses.set(fields[0], fields.slice(start, start + count));
	}
	return senses;
}

/**
 * WordNet's `index.sense`: how often each noun sense was tagged in its sample texts (SemCor),
 * keyed `lemma offset`. A first sense nobody tagged (batman, a soldier's servant) is a word
 * players would read another way, or not know.
 */
export function readTags(indexSense: string): Map<string, number> {
	const tags = new Map<string, number>();
	for (const line of indexSense.split('\n')) {
		const [key, offset, , count] = line.split(' ');
		const at = key?.indexOf('%1:') ?? -1;
		if (at > 0) tags.set(`${key.slice(0, at)} ${offset}`, Number(count));
	}
	return tags;
}

/** A synset named as NLTK names them, `dog.n.01`: the lemma's sense in WordNet's order. */
export function synsetOf(senses: Map<string, string[]>, name: string): string {
	const [lemma, , sense] = name.split('.');
	const offset = senses.get(lemma)?.[Number(sense) - 1];
	if (!offset) throw new Error(`WordNet has no ${name}`);
	return offset;
}

/**
 * Everyday words under some synsets: single words whose most common sense lies under one of
 * them, at least `minDepth` steps down (so `animal` itself, `female` or `young` stay out),
 * and never a proper noun. A word whose first sense is something else (head, queen, game)
 * is left out, as players would read it that way.
 */
export function wordsUnder(
	synsets: Map<string, Synset>,
	senses: Map<string, string[]>,
	roots: readonly string[],
	minDepth: number
): string[] {
	const depthOf = new Map<string, number>();
	const queue = roots.map((offset) => ({ offset, depth: 0 }));
	while (queue.length) {
		const { offset, depth } = queue.shift()!;
		if (depthOf.has(offset)) continue;
		depthOf.set(offset, depth);
		for (const next of synsets.get(offset)?.under ?? [])
			queue.push({ offset: next, depth: depth + 1 });
	}
	const words = new Set<string>();
	for (const [offset, depth] of depthOf) {
		if (depth < minDepth) continue;
		for (const word of synsets.get(offset)?.words ?? []) {
			const lemma = word.toLowerCase();
			if (!/^[a-z]+$/.test(word)) continue;
			if (senses.get(lemma)?.[0] !== offset) continue;
			words.add(lemma);
		}
	}
	return [...words];
}

/**
 * A word as players see it: a Wikipedia title or a name tidied, its first letter a capital,
 * and with `dropRegion` a place's ", State" left off.
 */
export function tidyWord(name: string, dropRegion = false): string {
	let plain = name
		.replaceAll('_', ' ')
		.replace(/\s*\([^)]*\)$/, '')
		.trim();
	// "Tulsa, Oklahoma" reads as Tulsa; "Washington, D.C." keeps its letters.
	if (dropRegion) plain = plain.replace(/, [^.,]+$/, '');
	return plain.charAt(0).toUpperCase() + plain.slice(1);
}

/** Whether a word fits a game: 1 to 4 words, at most 32 characters, not a bare id. */
export function playable(word: string): boolean {
	return (
		word.length > 0 &&
		word.length <= 32 &&
		word.split(/\s+/).length <= 4 &&
		!/^Q\d+$/.test(word) &&
		!/\d{3,}/.test(word)
	);
}

/** A candidate for a list: its word, how it was found, and its English Wikipedia title. */
export interface Candidate {
	word: string;
	title?: string;
	/** Its Wikidata item, for a list built from Wikidata. */
	id?: string;
}

export interface Ranked extends Candidate {
	views: number;
}

/**
 * The best-known candidates: ranked by their article's views in a month, at least `minViews`,
 * no word twice and none on the blocklist, the first `size` kept.
 */
export function rank(
	candidates: readonly Candidate[],
	views: ReadonlyMap<string, number>,
	options: { minViews: number; size: number; block: ReadonlySet<string> }
): Ranked[] {
	const seen = new Set<string>();
	return candidates
		.map((c) => ({ ...c, views: c.title ? (views.get(c.title) ?? 0) : 0 }))
		.filter((c) => c.views >= options.minViews)
		.sort((a, b) => b.views - a.views || a.word.localeCompare(b.word))
		.filter((c) => {
			const key = c.word.toLowerCase();
			if (seen.has(key) || options.block.has(key) || !playable(c.word)) return false;
			seen.add(key);
			return true;
		})
		.slice(0, options.size);
}

/** A Wikipedia article URL's title, as page views name it: `Pizza`, `Titanic_(1997_film)`. */
export const titleOf = (article: string): string =>
	decodeURIComponent(article.slice(article.lastIndexOf('/') + 1));
