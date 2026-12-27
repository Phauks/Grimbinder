/**
 * The two data packs Wildheart publishes for the word games (Trevor, 2026-12-26: "Move all"):
 * what `word-lists.json`, `generated-lists.json` and `questions.json` hold, as pack files. The
 * games need them on the Workshop, and screen tests put them in the Library.
 */
import type { DataPack } from '../../word-games/data-pack.ts';
import { mergeLists } from '../../word-games/word-lists.ts';
import generated from './generated-lists.json' with { type: 'json' };
import asked from './questions.json' with { type: 'json' };
import own from './word-lists.json' with { type: 'json' };

export const WORD_PACK: DataPack = {
	kind: 'data-pack',
	format: 1,
	id: 'word-lists',
	name: 'Word lists',
	about: 'Animals, movies and more. From Wikidata (CC0), Wikipedia and WordNet (Princeton).',
	words: [...mergeLists(own, generated)]
};

export const QUESTION_PACK: DataPack = {
	kind: 'data-pack',
	format: 1,
	id: 'fools-gold-questions',
	name: 'Fool’s Gold questions',
	about: 'Strange questions with true answers, built from Wikidata (CC0).',
	questions: asked
};
