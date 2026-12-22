/**
 * The questions Sounds Fishy asks: each has one true answer that few people know, and links to
 * where it comes from (Trevor, 2026-12-17: "sounds fishy will have to link to it's sources").
 * Built from Wikidata (CC0) by `npm run questions:generate`, by the recipe in
 * `scripts/questions/recipe.json`.
 */
import data from './questions.json' with { type: 'json' };

export interface Question {
	question: string;
	answer: string;
	/** Its Wikidata item, such as Q42. */
	item: string;
	/** Its English Wikipedia article's title. */
	article: string;
}

export interface QuestionKind {
	id: string;
	name: string;
	questions: readonly Question[];
}

export const QUESTION_KINDS: readonly QuestionKind[] = data;
/** Every kind together, New game's first choice. */
export const ALL_KINDS = 'all';

/** The questions of one kind, or of every kind; none for a kind this build doesn't have. */
export function questionsOf(kind: string): readonly Question[] | undefined {
	if (kind === ALL_KINDS) return QUESTION_KINDS.flatMap((k) => k.questions);
	return QUESTION_KINDS.find((k) => k.id === kind)?.questions;
}

/** Where a question's answer can be read. */
export const sourcesOf = ({ item, article }: Question) => ({
	wikipedia:
		`https://en.wikipedia.org/wiki/${encodeURIComponent(article.replaceAll(' ', '_'))}` as const,
	wikidata: `https://www.wikidata.org/wiki/${encodeURIComponent(item)}` as const
});
