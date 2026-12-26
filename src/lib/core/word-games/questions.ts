/**
 * The questions Fool's Gold asks: each has one true answer that few people know, and links to
 * where it comes from (Trevor, 2026-12-17).
 * Built from Wikidata (CC0) by `npm run questions:generate`, by the recipe in
 * `scripts/questions/recipe.json`.
 */
import data from './questions.json' with { type: 'json' };

export interface Question {
	question: string;
	answer: string;
	/** Its Wikidata item, such as Q42; a data pack's question may have none. */
	item?: string;
	/** Its English Wikipedia article's title. */
	article?: string;
}

export interface QuestionKind {
	id: string;
	name: string;
	questions: readonly Question[];
}

export const QUESTION_KINDS: readonly QuestionKind[] = data;
/** Every kind together, New game's first choice. */
export const ALL_KINDS = 'all';

/** Where a question's answer can be read, for what it names. */
export const sourcesOf = ({ item, article }: Question) => ({
	wikipedia: article
		? (`https://en.wikipedia.org/wiki/${encodeURIComponent(article.replaceAll(' ', '_'))}` as const)
		: undefined,
	wikidata: item
		? (`https://www.wikidata.org/wiki/${encodeURIComponent(item)}` as const)
		: undefined
});
