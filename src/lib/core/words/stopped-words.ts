/**
 * The words the app stops before other people see them (Trevor, 2026-12-25: "Stop it before it's
 * sent"): slurs and sexual words, whichever way they are dressed up. Plain swearing is allowed.
 * The Terms page says so in words people can read (routes/terms), without printing the list.
 *
 * The Worker asks this of everything others will see and refuses it (worker/stopped-words.ts);
 * the app asks first where there is no answer to wait for, such as a room's chat
 * (features/words/stopped-words.svelte.ts).
 *
 * THE LIST BELOW HOLDS OFFENSIVE WORDS, because stopping them needs them. It is our own.
 */

interface Entry {
	/** Letters and single spaces. A doubled letter asks for at least two ("Niger" is a country). */
	word: string;
	/** Also inside a longer word, such as a username: only for words no innocent word holds. */
	inside?: true;
	/** Innocent when this is right before it, or right after it. */
	notAfter?: string;
	notBefore?: string;
}

const plain = (words: string): Entry[] => words.split(', ').map((word) => ({ word }));

const LIST: readonly Entry[] = [
	// Slurs against people for who they are.
	{ word: 'nigger', inside: true, notAfter: 's' },
	{ word: 'nigga', inside: true, notBefore: 'r' },
	{ word: 'faggot', inside: true },
	{ word: 'coon', notAfter: 'maine ' },
	{ word: 'chink', notBefore: ' in ' },
	{ word: 'dyke', notAfter: 'van ' },
	{ word: 'kaffir', notBefore: ' lime' },
	...plain(
		'fag, tranny, trannie, shemale, kike, heeb, spic, gook, wetback, beaner, paki, jap, raghead, ' +
			'towelhead, sandnigger, jigaboo, porch monkey, darkie, pikey, gyppo, dago, muzzie, retard, ' +
			'retarded, carpet muncher, maricon, sudaca, schwuchtel, kanake, bougnoule, youpin'
	),
	// Sexual words.
	{ word: 'pornhub', inside: true },
	{ word: 'blowjob', inside: true },
	{ word: 'cocksuck', inside: true },
	{ word: 'bukkake', inside: true },
	{ word: 'cum', notBefore: ' laude' },
	...plain(
		'porn, porno, pornography, pornographic, pussy, pussies, cunt, blow job, handjob, hand job, ' +
			'rimjob, rim job, cumshot, cumming, jizz, dildo, buttplug, butt plug, gangbang, gang bang, ' +
			'deepthroat, deep throat, creampie, hentai, titties, boobs, penis, penises, vagina, clit, ' +
			'orgasm, masturbate, masturbating, masturbation, fellatio, cunnilingus, anal sex, oral sex, ' +
			'dick pic, my dick, my cock, your cock, nudes, milf, horny, rape, raped, raping, rapist, ' +
			'child porn, lolicon'
	)
];

/** Ways one letter is written to slip past a list. `*` stands for any letter left out. */
const WRITTEN: Record<string, string> = {
	a: 'a4@',
	b: 'b8',
	e: 'e3',
	g: 'g9',
	i: 'i1!',
	l: 'l1',
	o: 'o0',
	s: 's5$',
	t: 't7',
	u: 'uv'
};

/** Letters of other alphabets that look like ours. */
const LOOKALIKES: Record<string, string> = Object.fromEntries([
	['а', 'a'],
	['с', 'c'],
	['е', 'e'],
	['һ', 'h'],
	['і', 'i'],
	['ј', 'j'],
	['к', 'k'],
	['м', 'm'],
	['о', 'o'],
	['р', 'p'],
	['ѕ', 's'],
	['т', 't'],
	['х', 'x'],
	['у', 'y'],
	['α', 'a'],
	['ι', 'i'],
	['κ', 'k'],
	['ν', 'v'],
	['ο', 'o'],
	['ρ', 'p'],
	['τ', 't'],
	['υ', 'u'],
	['ı', 'i'],
	['ł', 'l'],
	['ø', 'o'],
	['đ', 'd']
]);

/** `word` as a pattern. The first letter is never `*`, so "***" and "a * b" are nothing. */
function letters(word: string): string {
	return [...word.matchAll(/(.)\1*/g)]
		.map(([run, letter], i) => {
			if (letter === ' ') return '[\\s_.\\-]+';
			const one = `[${WRITTEN[letter] ?? letter}${i ? '*' : ''}]`;
			// Drawn out counts, but one doubled letter makes another word: "rapping", "spice".
			return run.length > 1 ? `${one}{${run.length},}` : `(?:${one}{3,}|${one})`;
		})
		.join('');
}

const EDGE = '\\p{L}';
const pattern = ({ word, inside, notAfter = '', notBefore = '' }: Entry): string =>
	(notAfter ? `(?<!${notAfter})` : '') +
	(inside ? '' : `(?<!${EDGE})`) +
	letters(word) +
	(inside ? '' : `[s5$z]?(?!${EDGE})`) +
	(notBefore ? `(?!${notBefore})` : '');

const WORDS = new RegExp(LIST.map(pattern).join('|'), 'u');

/** Single letters spread out: "f a g g o t", "f.a.g.g.o.t". */
const SPREAD =
	/(?<![\p{L}\p{N}])[\p{L}\p{N}](?:[\s._\-*|/]{1,2}[\p{L}\p{N}](?![\p{L}\p{N}])){3,}/gu;

/** `text` in plain small letters, with where each came from. */
function plainLetters(text: string): { plain: string; from: number[] } {
	let plain = '';
	const from: number[] = [];
	let at = 0;
	for (const letter of text) {
		const bare = letter
			.normalize('NFKD')
			.replace(/[\p{M}\p{Cf}]/gu, '')
			.toLowerCase();
		for (const one of bare) {
			const written = LOOKALIKES[one] ?? one;
			plain += written;
			for (let i = 0; i < written.length; i++) from.push(at);
		}
		at += letter.length;
	}
	from.push(text.length);
	return { plain, from };
}

/**
 * The first word in `text` that other people may not be shown, as it was written; undefined when
 * there is none.
 */
export function stoppedWord(text: string): string | undefined {
	const { plain, from } = plainLetters(text);
	const found = WORDS.exec(plain);
	if (found) {
		return text.slice(from[found.index], from[found.index + found[0].length]).trim();
	}
	for (const spread of plain.matchAll(SPREAD)) {
		if (WORDS.test(spread[0].replace(/[^\p{L}\p{N}]/gu, ''))) {
			return text.slice(from[spread.index], from[spread.index + spread[0].length]).trim();
		}
	}
	return undefined;
}

/** Longer than any text people write; a picture or a sound kept as text is. */
const LONGEST = 20_000;

/** An id, a checksum or an address kept beside the words: its letters say nothing. */
const CODE = /^(?=\S*\d)\S{12,}$/;

/**
 * The first stopped word anywhere in `value`: a text, or the texts in a list or an object, such
 * as a game's file.
 */
export function stoppedIn(value: unknown): string | undefined {
	if (typeof value === 'string') return stoppedWord(value);
	if (typeof value !== 'object' || value === null) return undefined;
	for (const one of Object.values(value)) {
		if (typeof one === 'string') {
			if (one.length > LONGEST || one.startsWith('data:') || CODE.test(one)) continue;
		}
		const word = stoppedIn(one);
		if (word) return word;
	}
	return undefined;
}

/** Every text in `value`: itself, or those in a list or an object. */
export function textsIn(value: unknown): string[] {
	if (typeof value === 'string') return [value];
	return value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : [];
}

/**
 * The first stopped word in what a person typed. Unlike `stoppedIn`, it reads a text that looks
 * like an id or an address too, such as a link on a profile.
 */
export function stoppedInTyped(value: unknown): string | undefined {
	for (const text of textsIn(value)) {
		const word = stoppedWord(text);
		if (word) return word;
	}
	return undefined;
}
