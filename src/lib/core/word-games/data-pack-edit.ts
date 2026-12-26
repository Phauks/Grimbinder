/**
 * A data pack as its editor types it: a box of words, one a line, and a box of questions, one a
 * line, the answer after the question mark. A list or kind takes its id from its name, so one
 * named as another adds to it.
 */
import { DATA_PACK_FORMAT, DATA_PACK_KIND, type DataPack } from './data-pack.ts';
import type { Question } from './questions.ts';

/** One list or kind of question being typed. */
export interface PackDraftGroup {
	/** Kept from the pack being edited; a new one takes its name's. */
	id?: string;
	name: string;
	text: string;
}

export interface PackDraft {
	name: string;
	words: PackDraftGroup[];
	questions: PackDraftGroup[];
}

/** A name as an id: its letters and digits, hyphens between; `fallback` when it has none. */
export function idOf(name: string, fallback: string): string {
	const id = name
		.normalize('NFD')
		.replace(/\p{M}/gu, '')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);
	return id || fallback;
}

const linesOf = (text: string) =>
	text
		.split('\n')
		.map((line) => line.trim())
		.filter(Boolean);

/** A line as a question and its answer, parted at the last question mark; none without both. */
export function questionIn(line: string): Pick<Question, 'question' | 'answer'> | undefined {
	const at = line.lastIndexOf('?');
	if (at < 0) return undefined;
	const question = line.slice(0, at + 1).trim();
	const answer = line.slice(at + 1).trim();
	return question.length > 1 && answer ? { question, answer } : undefined;
}

/** The first line that isn't a question and its answer, counted from 1. */
export function badQuestionLine(text: string): number | undefined {
	const at = text.split('\n').findIndex((line) => line.trim() && !questionIn(line.trim()));
	return at < 0 ? undefined : at + 1;
}

export function draftOf(pack: DataPack | undefined): PackDraft {
	return {
		name: pack?.name ?? '',
		words: (pack?.words ?? []).map(({ id, name, words }) => ({ id, name, text: words.join('\n') })),
		questions: (pack?.questions ?? []).map(({ id, name, questions }) => ({
			id,
			name,
			text: questions.map((q) => `${q.question} ${q.answer}`).join('\n')
		}))
	};
}

/**
 * The draft as a pack's file, for `readDataPack` to check: `before` keeps its id, author and
 * what it says of each question's source. Lines that aren't questions are left out.
 */
export function packOf(draft: PackDraft, before: DataPack | undefined, newId: string): unknown {
	const sources = new Map(
		(before?.questions ?? []).flatMap((kind) => kind.questions.map((q) => [q.question, q]))
	);
	const words = draft.words
		.map((group, i) => ({
			id: group.id ?? idOf(group.name, `list-${i + 1}`),
			name: group.name.trim(),
			words: [...new Set(linesOf(group.text))]
		}))
		.filter((list) => list.name || list.words.length);
	const questions = draft.questions
		.map((group, i) => ({
			id: group.id ?? idOf(group.name, `kind-${i + 1}`),
			name: group.name.trim(),
			questions: linesOf(group.text).flatMap((line) => {
				const read = questionIn(line);
				if (!read) return [];
				const had = sources.get(read.question);
				return [had && had.answer === read.answer ? had : read];
			})
		}))
		.filter((kind) => kind.name || kind.questions.length);
	const name = draft.name.trim();
	return {
		...before,
		kind: DATA_PACK_KIND,
		format: DATA_PACK_FORMAT,
		id: before?.id ?? idOf(name, newId),
		name,
		words,
		questions
	};
}
