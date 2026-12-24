import {
	PUBLIC_LANGUAGES,
	parseListing,
	type PublicLanguage,
	type PublicListing
} from '#lib/core/sync/public-games.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';

/**
 * The Storyteller's listing as last written on this device, so New game and the next game
 * start from it. Kept as "starts in", not a time, so an old draft never names a past time.
 * With it, the Visibility card's other choice: whether spectators may join, public or private.
 */
const KEY = 'grimbinder-public-listing';
const FORMAT = 1;

/** When the game starts: now, or this many minutes after it is listed. */
export const STARTS_IN = ['now', 15, 30, 60, 120] as const;
export type StartsIn = (typeof STARTS_IN)[number];

export interface ListingDraft {
	listing: Omit<PublicListing, 'startsAt' | 'seats'>;
	startsIn: StartsIn;
	/** People may join without a seat (core/sync/room-spectators.ts). */
	spectators: boolean;
}

/** The device's language when it is one listings use, else English. */
function deviceLanguage(): PublicLanguage {
	const lang = (globalThis.navigator?.language ?? 'en').slice(0, 2) as PublicLanguage;
	return PUBLIC_LANGUAGES.includes(lang) ? lang : 'en';
}

export const emptyDraft = (): ListingDraft => ({
	listing: {
		name: '',
		description: '',
		tags: [],
		players: 'everyone',
		language: deviceLanguage(),
		talk: 'voice'
	},
	startsIn: 'now',
	spectators: true
});

export function readListingDraft(): ListingDraft {
	return readParsed(KEY, (raw) => {
		const r = raw as {
			v?: unknown;
			listing?: unknown;
			startsIn?: unknown;
			spectators?: unknown;
		} | null;
		if (r?.v !== FORMAT) return emptyDraft();
		const listing = parseListing(r.listing, Date.now());
		const startsIn = STARTS_IN.find((s) => s === r.startsIn);
		if (!listing || startsIn === undefined) return emptyDraft();
		const { name, description, tags, players, language, talk, rules } = listing;
		return {
			listing: {
				name,
				description,
				tags,
				players,
				language,
				talk,
				...(rules ? { rules } : {})
			},
			startsIn,
			spectators: r.spectators !== false
		};
	});
}

export function writeListingDraft(draft: ListingDraft): void {
	writeStored(KEY, { v: FORMAT, ...draft });
}

/** The listing to send: the draft, its start from now, and the seats planned if any. */
export function draftListing(draft: ListingDraft, now: number, seats?: number): PublicListing {
	const listing: PublicListing = { ...draft.listing };
	if (draft.startsIn !== 'now') listing.startsAt = now + draft.startsIn * 60_000;
	if (seats !== undefined) listing.seats = seats;
	return listing;
}
