/**
 * A word list for the secret word games: a category every player sees, the Imposter too, and the
 * words drawn from it. The app has none of its own: they come from data packs (`data-pack.ts`),
 * which a game needs on the Workshop (Trevor, 2026-12-26: "Move all").
 */
export interface WordList {
	id: string;
	name: string;
	words: readonly string[];
}

/** Own lists first, each with any generated words of the same id; then the other generated lists. */
export function mergeLists(
	first: readonly WordList[],
	second: readonly WordList[]
): readonly WordList[] {
	const unique = (words: readonly string[]) => {
		const seen = new Set<string>();
		return words.filter((word) => {
			const key = word.toLowerCase();
			if (seen.has(key)) return false;
			seen.add(key);
			return true;
		});
	};
	const byId = new Map(second.map((list) => [list.id, list]));
	const merged = first.map((list) => ({
		...list,
		words: unique([...list.words, ...(byId.get(list.id)?.words ?? [])])
	}));
	const ids = new Set(first.map((list) => list.id));
	return [...merged, ...second.filter((list) => !ids.has(list.id))];
}
