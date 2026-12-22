/**
 * The question generator's pure parts (Trevor, 2026-12-22: Sounds Fishy "Build as mocked"):
 * whether a fact makes a good question, and whether the article it links to says so.
 */

/** Lower case, with no accents, for comparing. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const wordsOf = (text: string) => plain(text).match(/[\p{L}\p{N}]+/gu) ?? [];

/**
 * The question already says the answer, or most of it: Rottweiler and Rottweil share a word's
 * start, Innsbruck holds the Inn, Nvidia is in Invidia.
 */
export function givesAway(subject: string, answer: string): boolean {
	const alike = (a: string, b: string) =>
		a.length > 2 &&
		b.length > 2 &&
		(a.includes(b) || b.includes(a) || (a.length > 3 && a.slice(0, 4) === b.slice(0, 4)));
	const small = new Set(['the', 'and', 'for', 'von', 'van', 'del']);
	const words = (text: string) => wordsOf(text).filter((w) => !small.has(w));
	const said = words(subject);
	return (
		plain(subject) === plain(answer) || words(answer).some((w) => said.some((s) => alike(s, w)))
	);
}

/** An animal or a dish as it is written mid-sentence: the lion, but the Arctic fox. */
export function asWritten(name: string, article: string): string {
	const small = name.charAt(0).toLowerCase() + name.slice(1);
	const count = (form: string) => article.split(form).length - 1;
	return count(small) > count(name) ? small : name;
}

/** A stage name whose first name is the same person's own, or short for it, asks nothing. */
export function sameFirstName(subject: string, answer: string): boolean {
	const [stage] = wordsOf(subject);
	return wordsOf(answer).some((w) => w.slice(0, 3) === stage?.slice(0, 3));
}

/** Short enough to read out, in letters everyone at the table can type. */
export const fits = (answer: string): boolean =>
	answer.length > 1 && answer.length <= 60 && /^[\p{Script=Latin}\p{N}\s.,'’&!?:-]+$/u.test(answer);

/** A name as it is said: no title after a comma, no bracketed note, its first letter a capital. */
export function tidyName(name: string): string {
	const said = name
		.replace(/\s*\([^)]*\)$/, '')
		.replace(/, \d+(st|nd|rd|th) .*$/, '')
		.trim();
	return said.charAt(0).toUpperCase() + said.slice(1);
}

const SAYS_NAMED = /\b(nam(e|ed|es|ing)|after|deriv|etymolog|inspir|refer|homage|tribute|origin)/;

/**
 * The linked article says the answer, so a player who follows the link finds it; with `named`
 * it says so where it speaks of the name.
 */
export function saidIn(article: string, answer: string, named = false): boolean {
	const text = plain(article);
	const said = plain(answer);
	for (let at = text.indexOf(said); at >= 0; at = text.indexOf(said, at + 1))
		if (!named || SAYS_NAMED.test(text.slice(Math.max(0, at - 160), at + said.length + 160)))
			return true;
	return false;
}
