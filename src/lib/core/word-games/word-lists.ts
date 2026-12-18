/**
 * The word lists for the secret word games: each a category every player sees, the Imposter
 * too, and the words drawn from it. Two sources, merged by list id:
 *
 * - `word-lists.json`, the app's own everyday lists (Trevor, 2026-12-17: "Our own lists, and
 *   typed words"), each approved by Trevor.
 * - `generated-lists.json`, built from open data by `npm run words:generate` (Trevor,
 *   2026-12-18): Wikidata and WordNet candidates, ranked by English Wikipedia page views. A
 *   monthly CI job rebuilds it as a pull request.
 *
 * A generated list with the id of an own list adds its words after the own ones.
 */
import own from './word-lists.json' with { type: 'json' };
import generated from './generated-lists.json' with { type: 'json' };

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

export const WORD_LISTS: readonly WordList[] = mergeLists(own, generated);
