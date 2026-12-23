/**
 * Flags a person shows on their profile (Trevor, 2026-12-23: "enable flag usage, next to name or
 * with images"): up to two beside their name, or one as a ring round their picture, as each
 * person picks. A flag can say something personal, so nobody has one until they choose it and
 * agree to who sees it; the day they did is kept with it. Every flag is one of ours, drawn in
 * `flag-art.ts` or a country's (`country-flags.ts`); nobody uploads one.
 *
 * Never logged, counted, searched or used to match people, and only sent where `room-flags.ts`
 * (their games) and `look.ts` (friends, everyone) say.
 */
import { isCountryFlag, type CountryFlagId } from './country-flags.ts';

/** The flags we draw, in the order the picker shows them (Trevor, 2026-12-23: "All 18"). */
export const DRAWN_FLAG_IDS = [
	'pride',
	'progress',
	'trans',
	'nonbinary',
	'genderfluid',
	'genderqueer',
	'agender',
	'intersex',
	'lesbian',
	'gay',
	'bi',
	'pan',
	'ace',
	'aro',
	'disability',
	'pirate',
	'racing',
	'midnight'
] as const;
export type DrawnFlagId = (typeof DRAWN_FLAG_IDS)[number];
export type FlagId = DrawnFlagId | CountryFlagId;

function isFlag(id: unknown): id is FlagId {
	return (
		typeof id === 'string' && (DRAWN_FLAG_IDS.some((flag) => flag === id) || isCountryFlag(id))
	);
}

/** Where a person's flags show: beside their name, or as a ring round their picture. */
export const FLAG_PLACES = ['name', 'ring'] as const;
export type FlagPlace = (typeof FLAG_PLACES)[number];

/** The most flags in each place: a ring is one flag. */
export const MAX_FLAGS: Readonly<Record<FlagPlace, number>> = { name: 2, ring: 1 };

/** A person's flags as others are sent them. */
export interface ShownFlags {
	ids: FlagId[];
	place: FlagPlace;
}

/** What a person chose, as their Profile keeps it. */
export interface FlagChoice extends ShownFlags {
	/** When they agreed to show them to the people the choice names (ISO date and time). */
	agreed: string;
	/** Their friends see them too. */
	friends: boolean;
	/** So does anyone who opens their profile page, once it is open and they are 18 or over. */
	everyone: boolean;
}

const fields = (raw: unknown) =>
	(typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;

/** Flags as sent; ones we don't have, repeats and extras are dropped, and none is undefined. */
export function parseShownFlags(raw: unknown): ShownFlags | undefined {
	const { ids: rawIds, place: rawPlace } = fields(raw);
	const place = FLAG_PLACES.find((p) => p === rawPlace);
	if (!place || !Array.isArray(rawIds)) return undefined;
	const ids = [...new Set(rawIds.filter(isFlag))].slice(0, MAX_FLAGS[place]);
	return ids.length ? { ids, place } : undefined;
}

/** A kept choice; undefined when it has no flags or nobody agreed to it. */
export function parseFlagChoice(raw: unknown): FlagChoice | undefined {
	const shown = parseShownFlags(raw);
	const { agreed, friends, everyone } = fields(raw);
	if (!shown || typeof agreed !== 'string' || Number.isNaN(Date.parse(agreed))) return undefined;
	return {
		...shown,
		agreed,
		// Everyone includes their friends.
		friends: friends === true || everyone === true,
		everyone: everyone === true
	};
}

/** A choice without who sees it and when it was made, which nobody else is told. */
export function shownFlags(choice: FlagChoice | undefined): ShownFlags | undefined {
	return choice && { ids: choice.ids, place: choice.place };
}

export function sameFlags(a: ShownFlags | undefined, b: ShownFlags | undefined): boolean {
	if (!a || !b) return a === b;
	return a.place === b.place && a.ids.join() === b.ids.join();
}

/** The flags to draw beside a name: none when they are a ring. */
export function nameFlags(flags: ShownFlags | undefined): readonly FlagId[] {
	return flags?.place === 'name' ? flags.ids : [];
}

/** The flag to draw round a picture: none when they are beside the name. */
export function ringFlag(flags: ShownFlags | undefined): FlagId | undefined {
	return flags?.place === 'ring' ? flags.ids[0] : undefined;
}
