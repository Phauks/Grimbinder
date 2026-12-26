/**
 * Data packs (Trevor, 2026-12-26: "Data packs"): word lists for the word games and questions for
 * Fool's Gold, made by anyone and shared on the Workshop. A pack's list with the id of another
 * list adds its words to it, and questions join a kind the same way.
 *
 * The file is plain JSON, so anyone can write one by hand:
 *
 *     { "kind": "data-pack", "format": 1, "id": "harbour", "name": "Harbour words",
 *       "words": [{ "id": "boats", "name": "Boats", "words": ["Canoe", "Ferry"] }],
 *       "questions": [{ "id": "sea", "name": "The sea", "questions": [
 *         { "question": "What is the left side of a ship called?", "answer": "Port" }] }] }
 *
 * It is data only: nothing in a pack is run.
 */
import { isObject } from '#lib/core/data/validate.ts';
import type { Question, QuestionKind } from './questions.ts';
import type { WordList } from './word-lists.ts';

export const DATA_PACK_KIND = 'data-pack';
/** Bumped when the format changes incompatibly; a file in another format doesn't load. */
export const DATA_PACK_FORMAT = 1;
export const MAX_DATA_PACK_NAME = 60;
export const MAX_DATA_PACK_AUTHOR = 60;
export const MAX_DATA_PACK_ABOUT = 2000;
/** Word lists, or kinds of question, in one pack. */
export const MAX_PACK_GROUPS = 40;
/** Words in a list, or questions of a kind. */
export const MAX_GROUP_ENTRIES = 2000;
export const MAX_GROUP_NAME = 60;
export const MAX_PACK_WORD = 80;
export const MAX_PACK_QUESTION = 300;
export const MAX_PACK_ANSWER = 100;
/** A Wikidata item, such as Q42, and a Wikipedia article's title: where an answer can be read. */
export const MAX_PACK_ARTICLE = 200;
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const ITEM = /^Q[0-9]{1,12}$/;

export interface DataPack {
	kind: typeof DATA_PACK_KIND;
	format: typeof DATA_PACK_FORMAT;
	id: string;
	name: string;
	author?: string;
	about?: string;
	words?: WordList[];
	questions?: QuestionKind[];
}

/** Why a file isn't a pack this app can use. */
export type DataPackProblem =
	| 'not-a-pack'
	| 'other-format'
	| 'no-id'
	| 'no-name'
	| 'too-long'
	| 'empty'
	| 'too-many'
	| 'bad-list'
	| 'bad-question';

export type DataPackRead =
	{ ok: true; pack: DataPack } | { ok: false; problem: DataPackProblem; where?: string };

/** Whether parsed JSON says it is a data pack (of any format), so Add can route it here. */
export function isDataPackFile(json: unknown): boolean {
	return isObject(json) && json.kind === DATA_PACK_KIND;
}

/** Trimmed text of at most `max` characters; none when it is blank, longer or not text. */
function text(value: unknown, max: number): string | undefined {
	if (typeof value !== 'string') return undefined;
	const trimmed = value.trim();
	return trimmed && trimmed.length <= max ? trimmed : undefined;
}

/** `value`'s entries, each read, when it is a list of 1 to `max` that all read. */
function every<T>(value: unknown, max: number, read: (entry: unknown) => T | undefined) {
	if (!Array.isArray(value) || value.length < 1 || value.length > max) return undefined;
	const entries = value.map(read);
	return entries.every((entry) => entry !== undefined) ? (entries as T[]) : undefined;
}

/** A list's or a kind's id and name. */
function head(value: unknown): { id: string; name: string } | undefined {
	if (!isObject(value) || typeof value.id !== 'string' || !ID.test(value.id)) return undefined;
	const name = text(value.name, MAX_GROUP_NAME);
	return name ? { id: value.id, name } : undefined;
}

function readList(value: unknown): WordList | undefined {
	const list = head(value);
	const words = every((value as WordList)?.words, MAX_GROUP_ENTRIES, (word) =>
		text(word, MAX_PACK_WORD)
	);
	return list && words ? { ...list, words } : undefined;
}

function readQuestion(value: unknown): Question | undefined {
	if (!isObject(value)) return undefined;
	const question = text(value.question, MAX_PACK_QUESTION);
	const answer = text(value.answer, MAX_PACK_ANSWER);
	if (!question || !answer) return undefined;
	const { item, article } = value;
	if (item !== undefined && !(typeof item === 'string' && ITEM.test(item))) return undefined;
	const title = article === undefined ? undefined : text(article, MAX_PACK_ARTICLE);
	if (article !== undefined && !title) return undefined;
	return {
		question,
		answer,
		...(typeof item === 'string' ? { item } : {}),
		...(title ? { article: title } : {})
	};
}

function readKind(value: unknown): QuestionKind | undefined {
	const kind = head(value);
	const questions = every((value as QuestionKind)?.questions, MAX_GROUP_ENTRIES, readQuestion);
	return kind && questions ? { ...kind, questions } : undefined;
}

/** Kinds of question off a device, as a room is sent them; none when they aren't. */
export const readQuestionKinds = (value: unknown): QuestionKind[] | undefined =>
	every(value, MAX_PACK_GROUPS, readKind);

export function readDataPack(json: unknown): DataPackRead {
	const fail = (problem: DataPackProblem, where?: string): DataPackRead => ({
		ok: false,
		problem,
		...(where ? { where } : {})
	});
	if (!isDataPackFile(json)) return fail('not-a-pack');
	const file = json as Record<string, unknown>;
	if (file.format !== DATA_PACK_FORMAT) return fail('other-format');
	if (typeof file.id !== 'string' || !ID.test(file.id)) return fail('no-id', 'id');
	const name = text(file.name, MAX_DATA_PACK_NAME);
	if (!name) return fail('no-name', 'name');
	const optional: { author?: string; about?: string } = {};
	for (const [key, max] of [
		['author', MAX_DATA_PACK_AUTHOR],
		['about', MAX_DATA_PACK_ABOUT]
	] as const) {
		if (file[key] === undefined) continue;
		const value = text(file[key], max);
		if (!value) return fail('too-long', key);
		optional[key] = value;
	}
	const pack: DataPack = {
		kind: DATA_PACK_KIND,
		format: DATA_PACK_FORMAT,
		id: file.id,
		name,
		...optional
	};
	for (const [key, read, problem] of [
		['words', readList, 'bad-list'],
		['questions', readKind, 'bad-question']
	] as const) {
		const groups = file[key];
		if (groups === undefined || (Array.isArray(groups) && !groups.length)) continue;
		if (!Array.isArray(groups)) return fail(problem, key);
		if (groups.length > MAX_PACK_GROUPS) return fail('too-many', key);
		const all = groups.map(read as (v: unknown) => WordList | QuestionKind | undefined);
		const bad = all.findIndex((group) => group === undefined);
		if (bad >= 0) return fail(problem, `${key}[${bad}]`);
		if (new Set(all.map((group) => group!.id)).size !== all.length) return fail(problem, key);
		Object.assign(pack, { [key]: all });
	}
	return pack.words || pack.questions ? { ok: true, pack } : fail('empty');
}
