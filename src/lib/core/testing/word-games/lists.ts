/**
 * The words and questions the app used to ship, now the Workshop's data packs (Trevor,
 * 2026-12-26: "Move all"). Tests play with them; the app has none of its own.
 *
 * - `word-lists.json`, our own everyday lists (Trevor, 2026-12-17: "Our own lists, and typed
 *   words"), each approved by Trevor.
 * - `generated-lists.json`, built from open data by `npm run words:generate` (Trevor,
 *   2026-12-18): Wikidata and WordNet candidates, ranked by English Wikipedia page views. A
 *   monthly CI job rebuilds it as a pull request.
 * - `questions.json`, made by `npm run questions:generate`.
 */
import type { PackList } from '#lib/core/word-games/table.ts';
import { mergeLists, type WordList } from '#lib/core/word-games/word-lists.ts';
import type { QuestionKind } from '#lib/core/word-games/questions.ts';
import generated from './generated-lists.json' with { type: 'json' };
import asked from './questions.json' with { type: 'json' };
import own from './word-lists.json' with { type: 'json' };

export const WORD_LISTS: readonly WordList[] = mergeLists(own, generated);
export const QUESTION_KINDS: readonly QuestionKind[] = asked;

/** A list as a setup carries it: its name and words. */
export function listed(id: string): { list: string; pack: PackList } {
	const found = WORD_LISTS.find((l) => l.id === id);
	if (!found) throw new Error(`no word list ${id}`);
	return { list: id, pack: { name: found.name, words: found.words } };
}
