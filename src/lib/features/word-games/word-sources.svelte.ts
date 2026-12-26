/**
 * What the word games draw from: the app's lists and questions with every data pack's added. A
 * setup carries what a pack adds, as a room's server can't see this device's Library.
 */
import type { BluffSetup } from '#lib/core/word-games/bluff.ts';
import { QUESTION_KINDS, type QuestionKind } from '#lib/core/word-games/questions.ts';
import type { PackList } from '#lib/core/word-games/table.ts';
import { mergeLists, WORD_LISTS, type WordList } from '#lib/core/word-games/word-lists.ts';
import { dataPacks } from './data-packs.svelte.ts';

/** The most questions of one kind a game takes with it, drawn at random: more than it asks. */
const QUESTIONS_TAKEN = 60;

/** Each kind of question, those of one id put together. */
function mergeKinds(
	first: readonly QuestionKind[],
	second: readonly QuestionKind[]
): QuestionKind[] {
	const joined = first.map((had) => {
		const asked = new Set(had.questions.map((q) => q.question));
		const more = second.find((kind) => kind.id === had.id)?.questions ?? [];
		return { ...had, questions: [...had.questions, ...more.filter((q) => !asked.has(q.question))] };
	});
	return [...joined, ...second.filter((kind) => !first.some((had) => had.id === kind.id))];
}

function sample<T>(entries: readonly T[], most: number): T[] {
	const left = [...entries];
	const taken: T[] = [];
	while (left.length && taken.length < most)
		taken.push(...left.splice(Math.floor(Math.random() * left.length), 1));
	return taken;
}

class WordSources {
	#lists = $derived(
		dataPacks.list.reduce<readonly WordList[]>(
			(lists, pack) => mergeLists(lists, pack.words ?? []),
			WORD_LISTS
		)
	);
	#kinds = $derived(
		dataPacks.list.reduce<readonly QuestionKind[]>(
			(kinds, pack) => mergeKinds(kinds, pack.questions ?? []),
			QUESTION_KINDS
		)
	);

	/** Every word list the games can draw from. */
	get wordLists(): readonly WordList[] {
		return this.#lists;
	}

	/** Every kind of question. */
	get questionKinds(): readonly QuestionKind[] {
		return this.#kinds;
	}

	/** Whether the games have a list with this id. */
	hasList(list: unknown): boolean {
		return this.#lists.some((l) => l.id === list);
	}

	/** The list as packs make it; none for one the app has as it is, or none at all. */
	pack(list: string): PackList | undefined {
		if (!dataPacks.list.some((p) => p.words?.some((l) => l.id === list))) return undefined;
		const found = this.#lists.find((l) => l.id === list);
		return found && { name: found.name, words: found.words };
	}

	/** A word game's setup with what packs add to its list. */
	withList<S extends { list: string; pack?: PackList }>(setup: S): S {
		const rest = { ...setup };
		delete rest.pack;
		const pack = this.pack(setup.list);
		return pack ? { ...rest, pack } : rest;
	}

	/** A game of made-up answers' setup with what packs add to its questions. */
	withQuestions<S extends Pick<BluffSetup, 'kind' | 'packs'>>(setup: S): S {
		const rest = { ...setup };
		delete rest.packs;
		if (!dataPacks.list.some((p) => p.questions?.length)) return rest;
		const wanted = this.#kinds.filter((k) => k.id === setup.kind);
		const packs = (wanted.length ? wanted : this.#kinds).map((kind) => ({
			...kind,
			questions: sample(kind.questions, QUESTIONS_TAKEN)
		}));
		return { ...rest, packs };
	}
}

export const wordSources = new WordSources();
