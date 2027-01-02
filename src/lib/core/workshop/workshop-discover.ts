/**
 * What Discover shows (plan M206; Trevor, 2026-12-26, picked "A: Front page"): the admins' picks,
 * games by how many are playing, extras for a game this device plays, looks and sounds, and what
 * few people have tried. Every row is worked out from the Workshop's list on the device, so
 * nothing about what someone plays or has is sent anywhere. A row puts what the reader has or has
 * seen further up last rather than leaving it out, so a small Workshop still fills it.
 */
import { fnv1a } from '#lib/core/text/hash.ts';
import { chartItems, DAY } from './workshop-charts.ts';
import type { WorkshopItem, WorkshopKind } from './workshop.ts';

/** Which items go last in a row: those in the Library, or already on the page. */
export type Later = (id: string) => boolean;

/** The big card and the two beside it. */
export const FRONT = 3;

const putLast = (items: readonly WorkshopItem[], later: Later): WorkshopItem[] => [
	...items.filter((item) => !later(item.id)),
	...items.filter((item) => later(item.id))
];

/**
 * The top of the page: the newest picks, most recent first, then the newest items in the places
 * left over. `picked` is how many of them an admin chose.
 */
export function frontItems(items: readonly WorkshopItem[]): {
	items: WorkshopItem[];
	picked: number;
} {
	const picks = items
		.filter((item) => item.picked !== undefined)
		.toSorted((a, b) => (b.picked ?? 0) - (a.picked ?? 0))
		.slice(0, FRONT);
	const rest = chartItems(
		items.filter((item) => item.picked === undefined),
		'newest'
	);
	return { items: [...picks, ...rest].slice(0, FRONT), picked: picks.length };
}

/** The games `players` people can play, what is popular lately first. */
export function gamesFor(
	items: readonly WorkshopItem[],
	players: number,
	later: Later
): WorkshopItem[] {
	const fits = items.filter(
		({ kind, players: range }) =>
			kind === 'game' && (!range || (range.min <= players && players <= range.max))
	);
	return putLast(chartItems(fits, 'trending'), later);
}

/** What the Workshop has for one game, by the id the Workshop files it under. */
export function extrasFor(
	items: readonly WorkshopItem[],
	game: string,
	later: Later
): WorkshopItem[] {
	const extras = items.filter((item) => item.kind !== 'game' && item.game === game);
	return putLast(chartItems(extras, 'trending'), later);
}

/**
 * The game to suggest extras for: the one played last that has any, else the one with the most.
 * Undefined when no item is for a game.
 */
export function gameWithExtras(
	items: readonly WorkshopItem[],
	played: readonly string[]
): { game: string; played: boolean } | undefined {
	const counts = new Map<string, number>();
	for (const { kind, game } of items) {
		if (kind !== 'game' && game) counts.set(game, (counts.get(game) ?? 0) + 1);
	}
	const last = played.find((game) => counts.has(game));
	if (last !== undefined) return { game: last, played: true };
	const [most] = [...counts].toSorted(([, a], [, b]) => b - a);
	return most && { game: most[0], played: false };
}

/** The kinds that change how a table looks or sounds, whatever it plays. */
const LOOKS: readonly WorkshopKind[] = [
	'background',
	'laurel',
	'sound-pack',
	'theme',
	'art-pack',
	'nomination-clock',
	'dice-set',
	'laurel-motion'
];

/** One of each kind in turn, so no kind fills a row; the kinds keep the order they are given in. */
function inTurn(items: readonly WorkshopItem[], kinds: readonly WorkshopKind[]): WorkshopItem[] {
	const byKind = kinds.map((kind) => items.filter((item) => item.kind === kind));
	const longest = Math.max(0, ...byKind.map((group) => group.length));
	return Array.from({ length: longest }, (_, i) =>
		byKind.flatMap((group) => group[i] ?? [])
	).flat();
}

export function looksAndSounds(items: readonly WorkshopItem[], later: Later): WorkshopItem[] {
	return putLast(inTurn(chartItems(items, 'trending'), LOOKS), later);
}

/** Fewer downloads than this is "not many people". */
const FEW_DOWNLOADS = 10;

/**
 * What few people have downloaded, a mix of kinds in an order that changes each day, so every
 * item gets its turn at the front.
 */
export function fewTried(
	items: readonly WorkshopItem[],
	now: number,
	later: Later
): WorkshopItem[] {
	const day = Math.floor(now / DAY);
	const place = ({ id }: WorkshopItem) => {
		const seed = `${id}:${day}`;
		return fnv1a(seed.length, (i) => seed.charCodeAt(i));
	};
	const few = items
		.filter((item) => item.downloads < FEW_DOWNLOADS)
		.map((item) => ({ item, at: place(item) }))
		.toSorted((a, b) => a.at - b.at)
		.map(({ item }) => item);
	return putLast(inTurn(few, [...new Set(few.map((item) => item.kind))]), later);
}

/** The next `size` of `items` after `from`, going round to the start; never one twice. */
export function nextOf<T>(items: readonly T[], from: number, size: number): T[] {
	return Array.from(
		{ length: Math.min(size, items.length) },
		(_, i) => items[(from + i) % items.length]
	);
}
