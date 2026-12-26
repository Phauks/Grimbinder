/**
 * What the word games draw from: every data pack's lists and questions. A setup carries what it
 * draws from, as a room's server can't see this device's Library.
 */
import type { BluffSetup } from '#lib/core/word-games/bluff.ts';
import type { QuestionKind } from '#lib/core/word-games/questions.ts';
import type { PackList } from '#lib/core/word-games/table.ts';
import { mergeLists, type WordList } from '#lib/core/word-games/word-lists.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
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
			[]
		)
	);
	#kinds = $derived(
		dataPacks.list.reduce<readonly QuestionKind[]>(
			(kinds, pack) => mergeKinds(kinds, pack.questions ?? []),
			[]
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

	/**
	 * The list a preview draws with: the one asked for, or the first; a few sample words on a
	 * device with no data pack.
	 */
	shownList(id: string | undefined): WordList {
		return (
			this.#lists.find((l) => l.id === id) ??
			this.#lists[0] ?? {
				id: 'sample',
				name: t('word-games.sampleList'),
				words: t('word-games.sampleWords').split(', ')
			}
		);
	}

	/** The same for a kind of question. */
	shownKind(id: string | undefined): QuestionKind {
		return (
			this.#kinds.find((k) => k.id === id) ??
			this.#kinds[0] ?? {
				id: 'sample',
				name: t('word-games.sampleList'),
				questions: [
					{ question: t('word-games.sampleQuestion'), answer: t('word-games.sampleAnswer') }
				]
			}
		);
	}

	/** The list's name and words, as a setup carries them; none when no pack has it. */
	pack(list: string): PackList | undefined {
		const found = this.#lists.find((l) => l.id === list);
		return found && { name: found.name, words: found.words };
	}

	/** A word game's setup with its list's words. */
	withList<S extends { list: string; pack?: PackList }>(setup: S): S {
		const rest = { ...setup };
		delete rest.pack;
		const pack = this.pack(setup.list);
		return pack ? { ...rest, pack } : rest;
	}

	/** A game of made-up answers' setup with the questions it asks from. */
	withQuestions<S extends Pick<BluffSetup, 'kind' | 'packs'>>(setup: S): S {
		const rest = { ...setup };
		delete rest.packs;
		if (!this.#kinds.length) return rest;
		const wanted = this.#kinds.filter((k) => k.id === setup.kind);
		const packs = (wanted.length ? wanted : this.#kinds).map((kind) => ({
			...kind,
			questions: sample(kind.questions, QUESTIONS_TAKEN)
		}));
		return { ...rest, packs };
	}
}

export const wordSources = new WordSources();
