/**
 * What the captions' model writes (Moonshine Tiny, run by features/voice/captions): its answer
 * is numbers, each a piece of a word in its own list, turned into text here; and the game's names
 * put right in it, as the model takes no hints and writes a name it never met as it sounds.
 */

/** The model's answer starts with this piece, and ends with the other. */
export const START = 1;
export const END = 2;

/** The mark a piece starts a word with. */
const WORD = '▁';
/** A piece that is one byte of a letter the list lacks, such as `<0xC3>`. */
const BYTE = /^<0x([0-9A-F]{2})>$/;
/** The pieces that are never text: `<unk>`, START and END. */
const SPECIAL = 3;

/** The most pieces the model may answer to `seconds` of sound: past it, it only repeats itself. */
export function mostPieces(seconds: number): number {
	return Math.ceil(seconds * 6.5) + 8;
}

/** The text of an answer; `pieces` is the model's list. */
export function textOf(answer: readonly number[], pieces: readonly string[]): string {
	const bytes: number[] = [];
	const encoder = new TextEncoder();
	for (const id of answer) {
		const piece = id < SPECIAL ? undefined : pieces[id];
		if (piece === undefined) continue;
		const byte = BYTE.exec(piece);
		if (byte) bytes.push(parseInt(byte[1]!, 16));
		else bytes.push(...encoder.encode(piece.replaceAll(WORD, ' ')));
	}
	return new TextDecoder().decode(new Uint8Array(bytes)).trim();
}

/** The words the model knows whole, in lower case: never a name it misheard. */
export function wholeWords(pieces: readonly string[]): ReadonlySet<string> {
	return new Set(
		pieces.filter((piece) => piece.startsWith(WORD)).map((piece) => piece.slice(1).toLowerCase())
	);
}

const ENDINGS = /(?:'s|s|es|ed|d|ing|ly|ers?)$/;

/** Whether `word` is an ordinary one: known whole, or with a common ending. */
function ordinary(word: string, words: ReadonlySet<string>): boolean {
	if (words.has(word)) return true;
	const stem = word.replace(ENDINGS, '');
	return stem !== word && stem.length > 2 && (words.has(stem) || words.has(`${stem}e`));
}

/** How many letters to change, add or take away to make `a` into `b`. */
function apart(a: string, b: string): number {
	let row = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const next = [i];
		for (let j = 1; j <= b.length; j++)
			next.push(
				Math.min(next[j - 1]! + 1, row[j]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
			);
		row = next;
	}
	return row[b.length]!;
}

/** A misheard name differs in at most this share of its letters. */
const NEAR = 0.34;
const SHORTEST = 3;

/**
 * `text` with each word that is no ordinary one written as the name it is nearest to, if near
 * enough. On 80 spoken sentences with 148 names (2026-12-23) it took the names right from 71% to
 * 84%, and changed 2 of 130 lines with none of those names in them.
 */
export function withNames(
	text: string,
	names: readonly string[],
	words: ReadonlySet<string>
): string {
	const known = new Map<string, string>();
	for (const name of names)
		for (const part of name.split(/[\s-]+/))
			if (part.length >= SHORTEST) known.set(part.toLowerCase(), part);
	return text.replace(/\p{L}[\p{L}'’]*/gu, (word) => {
		const [, stem, ending] = /^(.*?)(['’]s)?$/u.exec(word)!;
		const said = stem!.toLowerCase();
		if (said.length < SHORTEST || known.has(said) || ordinary(said, words)) return word;
		let best: { name: string; far: number } | undefined;
		for (const [key, name] of known) {
			const far = apart(said, key) / Math.max(said.length, key.length);
			if (far <= NEAR && (!best || far < best.far)) best = { name, far };
		}
		return best ? best.name + (ending ?? '') : word;
	});
}
