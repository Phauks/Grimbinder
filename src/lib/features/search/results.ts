import { foldForSearch } from '#lib/core/text/fold.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/** One thing the app's search can find, and how it opens. */
export interface Result {
	/** Its own among everything found. */
	id: string;
	icon: IconSlot;
	name: string;
	/** Where it is, or whose, after its name. */
	where: string;
	/** More words it is found by, which don't show. */
	words?: string;
	/** Its address; one that opens over the page has `open` in its place. */
	href?: string;
	open?: () => void;
}

export interface ResultGroup {
	id: string;
	label: string;
	results: readonly Result[];
	/** Its list isn't here yet. */
	loading?: boolean;
}

/** How many of a group show before "Show all". */
export const FEW = 3;

/**
 * The results with every word of the query in their name or other words, ignoring case and
 * accents: names that start with it first, then the other names, then the rest, each in the order
 * given. The same name in the same place is listed once. An empty query finds nothing.
 */
export function matching(all: readonly Result[], query: string): Result[] {
	const whole = foldForSearch(query).trim();
	const words = whole.split(/\s+/).filter(Boolean);
	if (words.length === 0) return [];
	const holds = (text: string) => words.every((word) => text.includes(word));
	const seen = new Set<string>();
	const ranked: Result[][] = [[], [], []];
	for (const result of all) {
		const name = foldForSearch(result.name);
		const rank = name.startsWith(whole)
			? 0
			: holds(name)
				? 1
				: result.words && holds(foldForSearch(`${result.name} ${result.words}`))
					? 2
					: undefined;
		const same = `${name}\n${result.where}`;
		if (rank === undefined || seen.has(same)) continue;
		seen.add(same);
		ranked[rank].push(result);
	}
	return ranked.flat();
}
