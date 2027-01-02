/**
 * The words of a PDF's page as one text, to search it (plan M262). A PDF says only which runs of
 * words are where: a line's end is a space here, and a word it splits with a hyphen is whole.
 */
export interface WordRun {
	text: string;
	/** The line ends after it. */
	ends?: boolean;
}

export interface PageText {
	text: string;
	/** Where each run starts in it, in order. */
	starts: readonly number[];
}

export interface Hit {
	from: number;
	to: number;
}

const SPLIT = /\p{L}-$/u;
const GOES_ON = /^\p{Ll}/u;

export function pageText(runs: readonly WordRun[]): PageText {
	let text = '';
	const starts: number[] = [];
	for (const [at, run] of runs.entries()) {
		starts.push(text.length);
		text += run.text;
		const next = runs[at + 1]?.text;
		if (!run.ends || next === undefined) continue;
		if (SPLIT.test(text) && GOES_ON.test(next)) text = text.slice(0, -1);
		else if (!/\s$/.test(text)) text += ' ';
	}
	return { text, starts };
}

/** Everywhere `words` are, whatever their case, and however much space is between them. */
export function findWords(text: string, words: string): Hit[] {
	const parts = words
		.trim()
		.split(/\s+/)
		.filter(Boolean)
		.map((part) => part.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&'));
	if (!parts.length) return [];
	const found = text.matchAll(new RegExp(parts.join('\\s+'), 'giu'));
	return [...found].map(({ index, 0: hit }) => ({ from: index, to: index + hit.length }));
}

const BEFORE = 36;
const AFTER = 60;

/** A hit with some of the words round it, cut between words. */
export function around(
	text: string,
	{ from, to }: Hit
): { before: string; hit: string; after: string } {
	const start = Math.max(0, from - BEFORE);
	const before = text.slice(start, from);
	const after = text.slice(to, to + AFTER);
	return {
		before: (start && /\s/.test(before) ? before.replace(/^\S*\s+/, '') : before).replace(
			/\s+/g,
			' '
		),
		hit: text.slice(from, to),
		after: (to + AFTER < text.length ? after.replace(/\s\S*$/, '') : after).replace(/\s+/g, ' ')
	};
}

/** A run's own words, cut where hits start and end in it. */
export function markedRun(
	run: WordRun,
	start: number,
	hits: readonly Hit[]
): { text: string; hit: boolean }[] {
	const pieces: { text: string; hit: boolean }[] = [];
	let at = 0;
	for (const { from, to } of hits) {
		const first = Math.max(at, from - start);
		const last = Math.min(run.text.length, to - start);
		if (last <= first) continue;
		if (first > at) pieces.push({ text: run.text.slice(at, first), hit: false });
		pieces.push({ text: run.text.slice(first, last), hit: true });
		at = last;
	}
	if (at < run.text.length) pieces.push({ text: run.text.slice(at), hit: false });
	return pieces;
}
