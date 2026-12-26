/**
 * What every secret word game shares: the players round one table, their names, the words a
 * round is drawn from (one of the app's lists or the host's own, Trevor 2026-12-17: "Our own
 * lists, and typed words") and the random draw.
 */
import { WORD_LISTS } from './word-lists.ts';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 20;
/** The word source that is the host's own typed words, not one of the app's lists. */
export const OWN_WORDS = 'own';

export type Random = () => number;

/** A round's clock: time left, and since when it has been running (none while stopped). */
export interface RoundClock {
	left: number;
	since?: number;
}

/** Time left on the clock at `now`, never below nothing. */
export function clockLeft(clock: RoundClock, now: number): number {
	return Math.max(0, clock.left - (clock.since === undefined ? 0 : now - clock.since));
}

/** The clock running from `now`, or as it was if it already runs. */
export const runningClock = (clock: RoundClock, now: number): RoundClock =>
	clock.since === undefined ? { ...clock, since: now } : clock;

/** The clock stopped at `now`, keeping the time left. */
export const stoppedClock = (clock: RoundClock, now: number): RoundClock => ({
	left: clockLeft(clock, now)
});

/** A whole number from 0 up to, not including, `count`. */
export const pick = (count: number, random: Random): number => Math.floor(random() * count);

/** Through capitals and back, as some letters share one: Turkish `ı` is `I`, so it reads as `i`. */
const plain = (text: string) =>
	text
		.normalize('NFD')
		.replace(/[^\p{L}\p{N}]/gu, '')
		.toUpperCase()
		.toLowerCase();

/** Nothing typed, but for spaces and punctuation. */
export const isBlank = (text: string): boolean => !plain(text);

/** The same word letter for letter, but for capitals, accents, spaces and punctuation. */
export const sameWord = (a: string, b: string): boolean => plain(a) === plain(b);

/** The host's typed words, trimmed, without blanks or repeats. */
export function cleanWords(words: readonly string[]): string[] {
	const seen = new Set<string>();
	return words
		.map((w) => w.trim())
		.filter((w) => w && !seen.has(w.toLowerCase()) && seen.add(w.toLowerCase()));
}

/** What keeps a table from starting: the player count, or a blank or repeated name. */
export function playersProblem(
	players: readonly string[],
	least = MIN_PLAYERS,
	most = MAX_PLAYERS
): 'players' | 'names' | undefined {
	const names = players.map((n) => n.trim());
	if (names.length < least || names.length > most) return 'players';
	if (names.some((n) => !n) || new Set(names.map((n) => n.toLowerCase())).size !== names.length)
		return 'names';
	return undefined;
}

/**
 * A list that data packs add to (`data-pack.ts`), as a game carries it: its name and words are
 * in the setup, as a room's server can't see the host's Library.
 */
export interface PackList {
	name: string;
	words: readonly string[];
}

/** The words a source offers: a list's, or the host's own; none for an unknown list. */
export function sourceWords(
	list: string,
	ownWords: readonly string[] | undefined,
	pack?: PackList
): readonly string[] | undefined {
	if (list === OWN_WORDS) return cleanWords(ownWords ?? []);
	return pack?.words ?? WORD_LISTS.find((l) => l.id === list)?.words;
}

/** A source's name, which every player sees; none for the host's own words. */
export function sourceName(list: string, pack?: PackList): string | undefined {
	if (list === OWN_WORDS) return undefined;
	return pack?.name ?? WORD_LISTS.find((l) => l.id === list)?.name;
}

/**
 * The next word or words from a source, `count` different ones, preferring words not yet
 * played this game: `used` starts over once the source runs out.
 */
export function drawWords(
	words: readonly string[],
	used: readonly string[],
	count: number,
	random: Random
): { words: string[]; used: string[] } {
	let fresh = words.filter((w) => !used.includes(w));
	let kept = [...used];
	if (fresh.length < count) {
		fresh = [...words];
		kept = [];
	}
	const drawn: string[] = [];
	while (drawn.length < count && fresh.length)
		drawn.push(fresh.splice(pick(fresh.length, random), 1)[0]);
	return { words: drawn, used: [...kept, ...drawn] };
}
