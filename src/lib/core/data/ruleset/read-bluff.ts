/**
 * Reads the file of a game of made-up answers (Trevor, 2026-12-22, the plan for every game in one
 * format): the header, roles and setup are read by the same checks as every other game's
 * (`read.ts`), and its answers, turns and points here. As with the other games the app runs
 * itself, every check is something that would leave a table stuck.
 */
import type { SpecValue } from '#lib/core/data/field-spec.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import { BLUFF_PARTS } from './bluff-parts.ts';
import { checkDealing, readHeader, readParts, type GameHeader } from './read.ts';

export type BluffParts = {
	[K in keyof typeof BLUFF_PARTS]: SpecValue<(typeof BLUFF_PARTS)[K]['spec']>;
};

/** A game of made-up answers: its name and where its rules come from, then every part. */
export type BluffRules = GameHeader & BluffParts;

/** The most a file may ask of a table, whoever wrote it, well past any published game's. */
const MOST = { players: 20, turns: 10, points: 99 };

type Add = (key: string, message: string) => void;

/** `raw` as the file of a game of made-up answers, or every problem found in it. */
export function readBluff(
	raw: unknown
): { ok: true; rules: BluffRules } | { ok: false; issues: readonly string[] } {
	const issues = new Issues();
	if (!isObject(raw)) {
		issues.add('', 'expected an object');
		return { ok: false, issues: issues.list };
	}
	const { header, rest } = readHeader(raw, issues);
	const parts = readBluffParts(rest, '', issues);
	return parts && header
		? { ok: true, rules: { ...header, ...parts } }
		: { ok: false, issues: issues.list };
}

/** Its parts, read under `path` as `readGameParts` reads a board game's. */
export function readBluffParts(raw: unknown, path: string, issues: Issues): BluffParts | undefined {
	const parts = readParts(BLUFF_PARTS, raw, path, issues, true) as BluffParts | undefined;
	if (!parts) return undefined;
	const before = issues.list.length;
	const add: Add = (key, message) => issues.add(path ? `${path}.${key}` : key, message);
	for (const check of [checkRoles, checkTable]) check(parts, add);
	return issues.list.length > before ? undefined : parts;
}

/** A bundled game, which must read cleanly: a problem is a bug in the app's own data. */
export function bundledBluff(raw: unknown): BluffRules {
	const read = readBluff(raw);
	if (!read.ok) throw new Error(`Invalid bundled game:\n${read.issues.join('\n')}`);
	return read.rules;
}

/** One player with the true answer at every table, and the rest, told apart by their ids. */
function checkRoles({ types, setup }: BluffParts, add: Add): void {
	if (types.length !== 2 || types.filter((type) => type.rest).length !== 1)
		return add('types', 'exactly two, one of them the rest');
	if (setup.max <= MOST.players) checkDealing({ alignments: [], types, setup }, add);
}

/** Someone to guess, someone with the truth, and a made-up answer to find; numbers in reach. */
function checkTable({ setup, turns, points }: BluffParts, add: Add): void {
	if (setup.kind !== 'free')
		add('setup.kind', 'must be free: one player has the true answer at every table');
	if (setup.min < 3) add('setup.min', 'must be at least 3');
	if (setup.max > MOST.players) add('setup.max', `no more than ${MOST.players}`);
	if (turns.most > MOST.turns) add('turns.most', `no more than ${MOST.turns}`);
	if (turns.first > turns.most) add('turns.first', 'no more than turns.most');
	if (turns.small && turns.small.first > turns.most)
		add('turns.small.first', 'no more than turns.most');
	for (const [why, count] of Object.entries(points)) {
		if (count > MOST.points) add(`points.${why}`, `no more than ${MOST.points}`);
		if (count < 0) add(`points.${why}`, 'must be at least 0');
	}
}
