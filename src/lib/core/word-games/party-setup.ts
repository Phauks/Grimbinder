/**
 * What every word game's room reads out of the setup a host sends (core/party): where the words
 * come from, checked for shape, and stand-in names for however many players joined, so a game's
 * own `setupProblem` can check the rest.
 */
import { isObject } from '../data/validate.ts';
import { MAX_CLOCK_SECONDS } from '../one-night/day-clock.ts';
import { MAX_GROUP_ENTRIES, MAX_GROUP_NAME, MAX_PACK_WORD } from './data-pack.ts';
import type { PackList } from './table.ts';

export interface WordSource {
	list: string;
	ownWords?: string[];
	/** The list's name and words as the host's data packs make it. */
	pack?: PackList;
}

const isWords = (v: unknown, most: number): v is string[] =>
	Array.isArray(v) &&
	v.length <= most &&
	v.every((w) => typeof w === 'string' && w.length <= MAX_PACK_WORD);

/** A carried list off a device; none when it isn't one. */
function readPackList(raw: unknown): PackList | null {
	if (!isObject(raw)) return null;
	const { name, words } = raw;
	if (typeof name !== 'string' || !name || name.length > MAX_GROUP_NAME) return null;
	return isWords(words, MAX_GROUP_ENTRIES) ? { name, words } : null;
}

/** The list named and the host's own words; none when either isn't one. */
export function readSource(raw: unknown): (WordSource & { raw: Record<string, unknown> }) | null {
	if (typeof raw !== 'object' || raw === null) return null;
	const setup = raw as Record<string, unknown>;
	const { list, ownWords } = setup;
	if (typeof list !== 'string') return null;
	if (
		ownWords !== undefined &&
		!(Array.isArray(ownWords) && ownWords.every((w) => typeof w === 'string'))
	)
		return null;
	const pack = setup.pack === undefined ? undefined : readPackList(setup.pack);
	if (pack === null) return null;
	return {
		raw: setup,
		list,
		...(ownWords === undefined ? {} : { ownWords: ownWords as string[] }),
		...(pack ? { pack } : {})
	};
}

/** A clock's length off a device: whole seconds, within the longest a clock may run. */
export const isSeconds = (v: unknown): v is number =>
	Number.isInteger(v) && (v as number) > 0 && (v as number) <= MAX_CLOCK_SECONDS;

/** Different names for `seats` players. */
export const anyPlayers = (seats: number): string[] =>
	Array.from({ length: seats }, (_, seat) => String(seat + 1));
