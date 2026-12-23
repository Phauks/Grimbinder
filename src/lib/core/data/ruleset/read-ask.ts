/**
 * Reads the file of a secret word game of questions (Trevor, 2026-12-22, the plan for every game
 * in one format): the header, teams, roles and setup are read by the same checks as every other
 * game's (`read.ts`), and its questions and ending here. As with the other games the app runs
 * itself, every check is something that would leave a table stuck.
 */
import type { SpecValue } from '#lib/core/data/field-spec.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import { ASK_PARTS } from './ask-parts.ts';
import { checkDealing, readHeader, readParts, type GameHeader } from './read.ts';

export type AskParts = {
	[K in keyof typeof ASK_PARTS]: SpecValue<(typeof ASK_PARTS)[K]['spec']>;
};

/** A game of questions: its name and where its rules come from, then every part. */
export type AskRules = GameHeader & AskParts;

/** Whom the table looks for once the questions are over. */
export type AskSearch = AskParts['ending']['found'];

/** The most a file may ask of a table, whoever wrote it, well past any published game's. */
const MOST = { players: 20, types: 10, answers: 99, seconds: 99 * 60 };

type Add = (key: string, message: string) => void;

/** `raw` as a game of questions' file, or every problem found in it. */
export function readAsk(
	raw: unknown
): { ok: true; rules: AskRules } | { ok: false; issues: readonly string[] } {
	const issues = new Issues();
	if (!isObject(raw)) {
		issues.add('', 'expected an object');
		return { ok: false, issues: issues.list };
	}
	const { header, rest } = readHeader(raw, issues);
	const parts = readAskParts(rest, '', issues);
	return parts && header
		? { ok: true, rules: { ...header, ...parts } }
		: { ok: false, issues: issues.list };
}

/** A game of questions' parts, read under `path` as `readGameParts` reads a board game's. */
export function readAskParts(raw: unknown, path: string, issues: Issues): AskParts | undefined {
	const parts = readParts(ASK_PARTS, raw, path, issues, true) as AskParts | undefined;
	if (!parts) return undefined;
	const before = issues.list.length;
	const add: Add = (key, message) => issues.add(path ? `${path}.${key}` : key, message);
	for (const check of [checkSize, checkDealing, checkRoles, checkSeats, checkEnding]) {
		check(parts, add);
		if (issues.list.length > before) return undefined;
	}
	return parts;
}

/** A bundled game, which must read cleanly: a problem is a bug in the app's own data. */
export function bundledAsk(raw: unknown): AskRules {
	const read = readAsk(raw);
	if (!read.ok) throw new Error(`Invalid bundled game:\n${read.issues.join('\n')}`);
	return read.rules;
}

/**
 * How many of each role a table of this size is dealt, the rest left out: as the setup sheet
 * says, or one of each where there is none.
 */
export function dealtOf(
	{ types, setup }: Pick<AskParts, 'types' | 'setup'>,
	players: number
): [id: string, count: number][] {
	const row = setup.kind === 'table' ? setup.counts[players] : undefined;
	return types.flatMap(({ id, rest }): [string, number][] =>
		rest ? [] : [[id, setup.kind === 'table' ? (row?.[id] ?? 0) : 1]]
	);
}

/** Numbers within `MOST`, checked first so no later check loops over a huge one. */
function checkSize({ setup, types, questions, ending }: AskParts, add: Add): void {
	const most = (key: string, count: number, limit: number) => {
		if (count > limit) add(key, `no more than ${limit}`);
	};
	most('setup.max', setup.max, MOST.players);
	most('types', types.length, MOST.types);
	most('questions.seconds', questions.seconds, MOST.seconds);
	for (const [answer, count] of Object.entries(questions.answers ?? {})) {
		most(`questions.answers.${answer}`, count, MOST.answers);
		if (count < 0) add(`questions.answers.${answer}`, 'must be at least 0');
	}
	most('ending.found.seconds', ending.found.seconds ?? 0, MOST.seconds);
	most('ending.missed.seconds', ending.missed?.seconds ?? 0, MOST.seconds);
}

/** One role for most of the table, who don't know the word, and at least one who does. */
function checkRoles({ alignments, types }: AskParts, add: Add): void {
	const rest = types.filter((type) => type.rest);
	if (rest.length !== 1) add('types', 'exactly one must be the rest');
	if (!types.some((type) => type.card === 'word')) add('types', 'one must know the word');
	types.forEach((type, i) => {
		if (!type.rest) return;
		if (type.card === 'word') add(`types[${i}].card`, 'the rest don’t know the word');
		if (type.neverAnswers) add(`types[${i}].neverAnswers`, 'someone must be able to answer');
	});
	const side = alignments.findIndex(({ id }) => id === rest[0]?.alignment);
	if (side >= 0 && alignments[side].informed)
		add(`alignments[${side}].informed`, 'the rest’s side can’t know each other');
}

/** Every table it seats has someone left for the rest, with the one who answers. */
function checkSeats({ types, setup, questions }: AskParts, add: Add): void {
	if (setup.min < 3) add('setup.min', 'must be at least 3');
	const roleless = questions.answerer.hasRole ? 0 : 1;
	for (let players = setup.min; players <= setup.max; players++) {
		const dealt = dealtOf({ types, setup }, players).reduce((sum, [, count]) => sum + count, 0);
		if (dealt + roleless >= players) {
			const key = setup.kind === 'table' ? `setup.counts.${players}` : 'setup.min';
			return add(key, 'leaves no one for the rest');
		}
	}
}

/** Whoever is looked for is always dealt, and whoever names them is on another side. */
function checkEnding(game: AskParts, add: Add): void {
	const { types, setup, ending } = game;
	const { found, missed } = ending;
	const rest = types.find((type) => type.rest)!;
	const counts = (id: string): number[] =>
		Array.from({ length: setup.max - setup.min + 1 }, (_, i) => {
			const row = dealtOf(game, setup.min + i);
			return row.find(([role]) => role === id)?.[1] ?? 0;
		});
	const check = (at: string, { seek, by, seconds }: AskSearch) => {
		for (const [key, id] of Object.entries({ seek, by })) {
			if (id === undefined) continue;
			const role = types.find((type) => type.id === id);
			if (!role) add(`${at}.${key}`, `no type “${id}”`);
			else if (role.rest) add(`${at}.${key}`, 'can’t be the rest');
			else if (counts(id).includes(0)) add(`${at}.${key}`, 'must be dealt at every table');
		}
		const sideOf = (id: string) => types.find((type) => type.id === id)?.alignment;
		if (sideOf(seek) === (by === undefined ? rest.alignment : sideOf(by)))
			add(`${at}.seek`, 'must be on another side than whoever names them');
		if (seconds !== undefined && by === undefined)
			add(`${at}.seconds`, 'only where a role talks it over');
	};
	check('ending.found', found);
	if (missed) check('ending.missed', missed);
	if (!found.finder) return;
	if (found.by !== undefined) add('ending.found.finder', 'only where everyone points');
	if (counts(found.seek).some((count) => count > 1))
		add('ending.found.finder', 'only where one player is looked for');
	// Cleared, with the one who answers, they leave two to point at.
	if (setup.min < 4) add('setup.min', 'must be at least 4 with ending.found.finder');
}
