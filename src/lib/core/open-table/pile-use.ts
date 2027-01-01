/**
 * What a pile of the open table is for (plan M257; Trevor, 2027-01-01: "Need a draw pile and
 * discard pile. In some games you can search through these in an exact order, or at least know
 * what is there"): one to draw from, the discards, or the cards out of the game; and who sees what
 * on looking through it. A pile with a use keeps its place when it is empty.
 */
import type { PieceFace, PieceSides } from './pieces.ts';

export const PILE_JOBS = ['draw', 'discard', 'removed'] as const;
export type PileJob = (typeof PILE_JOBS)[number];

/** What looking through it shows: the cards in their order, sorted instead, or how many. */
export const LOOKINGS = ['order', 'cards', 'count'] as const;
export type Looking = (typeof LOOKINGS)[number];

export interface PileUse {
	as: PileJob;
	/** When it isn't the usual for its job: a draw pile's order is hidden, the others' is not. */
	looking?: Looking;
	/** Whose it is, by member id; everyone's without. */
	whose?: string;
	/** Nobody else may look through it. */
	own?: true;
	/** A draw pile that has run out takes the discards, shuffled. */
	refill?: true;
}

/** A pile someone can put a card in without choosing where it lies. */
export const PILE_PLACES = ['draw-top', 'draw-bottom', 'discard', 'removed'] as const;
export type PilePlace = (typeof PILE_PLACES)[number];

export const usualLooking = (as: PileJob): Looking => (as === 'draw' ? 'cards' : 'order');
/** A plain pile that lies face down is as a draw pile is: most decks are never said to be one. */
export const lookingThrough = (use: PileUse | undefined, down = false): Looking =>
	use ? (use.looking ?? usualLooking(use.as)) : down ? 'cards' : 'order';

/** Whether this person may look through a pile with this use. */
export const mayLook = (use: PileUse | undefined, member: string | undefined): boolean =>
	lookingThrough(use) !== 'count' && !(use?.own && use.whose !== member);

const isMember = (value: unknown): value is string =>
	typeof value === 'string' && /^[\w-]{1,40}$/.test(value);

/** The use in this JSON, with only what such a pile may have; none when it isn't one. */
export function readPileUse(raw: unknown): PileUse | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const { looking, whose, own, refill, ...rest } = raw as Record<string, unknown>;
	const as = PILE_JOBS.find((job) => job === rest.as);
	if (!as) return undefined;
	const shows = LOOKINGS.find((one) => one === looking);
	return {
		as,
		...(shows && shows !== usualLooking(as) ? { looking: shows } : {}),
		...(isMember(whose) ? { whose, ...(own === true ? { own: true as const } : {}) } : {}),
		...(as === 'draw' && refill === true ? { refill: true as const } : {})
	};
}

/* Looking through one whose order is hidden. */

const compare = new Intl.Collator('en', { numeric: true }).compare;

/**
 * The places of a pile's cards, the same cards together, in an order that says nothing of the real
 * one: by name, and those without one as they are on their maker's sheet.
 */
export function sortedPlaces(pile: readonly PieceSides[]): number[][] {
	const alike = new Map<string, { front: PieceFace; places: number[] }>();
	pile.forEach(({ front }, at) => {
		const key = JSON.stringify(front);
		const same = alike.get(key);
		if (same) same.places.push(at);
		else alike.set(key, { front, places: [at] });
	});
	return [...alike]
		.sort(
			([keyA, { front: a }], [keyB, { front: b }]) =>
				Number(!a.words) - Number(!b.words) ||
				compare(a.words ?? '', b.words ?? '') ||
				compare(a.picture?.file ?? '', b.picture?.file ?? '') ||
				(a.picture?.square?.at ?? 0) - (b.picture?.square?.at ?? 0) ||
				(keyA < keyB ? -1 : 1)
		)
		.map(([, { places }]) => places);
}
