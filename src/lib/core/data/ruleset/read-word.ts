/**
 * Reads a secret word game's file (Trevor, 2026-12-22, the plan for every game in one format):
 * the header, teams, roles and setup are read by the same checks as every other game's
 * (`read.ts`), and its word, clues and vote by `checkWord`. As with an election or a one night
 * game, a file must hold together on its own: every check here is something that would leave a
 * table stuck.
 */
import type { SpecValue } from '#lib/core/data/field-spec.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import { checkDealing, readHeader, readParts, type GameHeader } from './read.ts';
import { WORD_PARTS } from './word-parts.ts';

export type WordParts = {
	[K in keyof typeof WORD_PARTS]: SpecValue<(typeof WORD_PARTS)[K]['spec']>;
};

/** A secret word game: its name and where its rules come from, then every part. */
export type WordRules = GameHeader & WordParts;

/** The most a file may ask of a table, whoever wrote it, well past any published game's. */
const MOST = { players: 20, roles: 10, rounds: 5, grid: 25 };

type Add = (key: string, message: string) => void;

/** `raw` as a secret word game's file, or every problem found in it. */
export function readWord(
	raw: unknown
): { ok: true; rules: WordRules } | { ok: false; issues: readonly string[] } {
	const issues = new Issues();
	if (!isObject(raw)) {
		issues.add('', 'expected an object');
		return { ok: false, issues: issues.list };
	}
	const { header, rest } = readHeader(raw, issues);
	const parts = readWordParts(rest, '', issues);
	return parts && header
		? { ok: true, rules: { ...header, ...parts } }
		: { ok: false, issues: issues.list };
}

/** A secret word game's parts, read under `path` as `readGameParts` reads a board game's. */
export function readWordParts(raw: unknown, path: string, issues: Issues): WordParts | undefined {
	const parts = readParts(WORD_PARTS, raw, path, issues, true) as WordParts | undefined;
	if (!parts) return undefined;
	const before = issues.list.length;
	const add: Add = (key, message) => issues.add(path ? `${path}.${key}` : key, message);
	for (const check of [checkSize, checkDealing, checkRoles, checkWord]) {
		check(parts, add);
		if (issues.list.length > before) return undefined;
	}
	return parts;
}

/** A bundled game, which must read cleanly: a problem is a bug in the app's own data. */
export function bundledWord(raw: unknown): WordRules {
	const read = readWord(raw);
	if (!read.ok) throw new Error(`Invalid bundled game:\n${read.issues.join('\n')}`);
	return read.rules;
}

/** Counts within `MOST`, checked first so no later check loops over a huge one. */
function checkSize({ setup, types, word, clues }: WordParts, add: Add): void {
	const most = (key: string, count: number, limit: number) => {
		if (count > limit) add(key, `no more than ${limit}`);
	};
	most('setup.max', setup.max, MOST.players);
	types.forEach((type, i) => most(`types[${i}].count.most`, type.count?.most ?? 1, MOST.roles));
	most('word.grid', word.grid ?? 0, MOST.grid);
	most('clues.rounds.most', clues.rounds?.most ?? 1, MOST.rounds);
}

/** One role for most of the table, who know the word, and at least one who doesn't. */
function checkRoles(game: WordParts, add: Add): void {
	// Everyone votes for someone else, and one player's word is no one else's.
	if (game.setup.min < 3) add('setup.min', 'must be at least 3');
	if (game.setup.kind !== 'free') add('setup.kind', 'must be free: the host picks the roles');
	const once = game.vote.until === 'once';
	const others = game.types.filter((type) => !type.rest);
	if (game.types.length - others.length !== 1) add('types', 'exactly one must be the rest');
	if (!others.length) add('types', 'no one is without the word');
	if (once && others.length > 1)
		add('types', 'one vote finds one role, so only one beside the rest');
	game.types.forEach((type, i) => {
		const at = `types[${i}]`;
		if (type.rest) {
			if (type.card !== 'word') add(`${at}.card`, 'the rest hold the word');
			if (type.count) add(`${at}.count`, 'the rest are everyone left');
			if (type.guess) add(`${at}.guess`, 'the rest know the word');
			if (type.notFirst) add(`${at}.notFirst`, 'someone must start the clues');
			return;
		}
		if (type.card === 'word') add(`${at}.card`, 'only the rest hold the word');
		const { count } = type;
		if (!count) return;
		if (once) add(`${at}.count`, 'one vote finds one player');
		if (count.least < 0) add(`${at}.count.least`, 'must be at least 0');
		if (count.first < count.least || count.first > count.most) {
			add(`${at}.count.first`, 'must be from least to most');
		}
	});
	// Were every other role the host's to leave out, a table could deal no one without the word.
	if (others.length && others.every((type) => type.count?.least === 0)) {
		add('types', 'one beside the rest must always be dealt');
	}
}

/** The word, clues and vote are ones a table can play. */
function checkWord({ alignments, types, word, clues, vote }: WordParts, add: Add): void {
	const { rounds } = clues;
	if (rounds && rounds.first > rounds.most) {
		add('clues.rounds.first', 'more than the most');
	}
	if (vote.until === 'once') {
		if (word.master && types.some((type) => type.card === 'near')) {
			add('word.master', 'writes one word, so no role may hold a near one');
		}
		return;
	}
	if (vote.points) add('vote.points', 'only with one vote');
	if (word.master) add('word.master', 'only with one vote');
	for (const type of [types.find((t) => t.rest), types.find((t) => !t.rest)]) {
		const i = alignments.findIndex((side) => side.id === type?.alignment);
		if (i >= 0 && !alignments[i].winLine) add(`alignments[${i}].winLine`, 'missing');
	}
}
