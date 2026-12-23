/**
 * Reads the file of a quick guessing game (Trevor, 2026-12-22, the plan for every game in one
 * format): the header and setup are read by the same checks as every other game's (`read.ts`),
 * and its words and turns here. As with the other games the app runs itself, every check is
 * something that would leave a table stuck.
 */
import type { SpecValue } from '#lib/core/data/field-spec.ts';
import { isObject, Issues } from '#lib/core/data/validate.ts';
import { QUICK_PARTS } from './quick-parts.ts';
import { checkDealing, readHeader, readParts, type GameHeader } from './read.ts';

export type QuickParts = {
	[K in keyof typeof QUICK_PARTS]: SpecValue<(typeof QUICK_PARTS)[K]['spec']>;
};

/** A quick guessing game: its name and where its rules come from, then every part. */
export type QuickRules = GameHeader & QuickParts;

/** The most a file may ask of a table, whoever wrote it, well past any published game's. */
const MOST = { players: 20, seconds: 99 * 60 };

/** `raw` as a quick guessing game's file, or every problem found in it. */
export function readQuick(
	raw: unknown
): { ok: true; rules: QuickRules } | { ok: false; issues: readonly string[] } {
	const issues = new Issues();
	if (!isObject(raw)) {
		issues.add('', 'expected an object');
		return { ok: false, issues: issues.list };
	}
	const { header, rest } = readHeader(raw, issues);
	const parts = readQuickParts(rest, '', issues);
	return parts && header
		? { ok: true, rules: { ...header, ...parts } }
		: { ok: false, issues: issues.list };
}

/** A quick guessing game's parts, read under `path` as `readGameParts` reads a board game's. */
export function readQuickParts(raw: unknown, path: string, issues: Issues): QuickParts | undefined {
	const parts = readParts(QUICK_PARTS, raw, path, issues, true) as QuickParts | undefined;
	if (!parts) return undefined;
	const before = issues.list.length;
	const add = (key: string, message: string) => issues.add(path ? `${path}.${key}` : key, message);
	const { setup, turns } = parts;
	if (setup.max > MOST.players) add('setup.max', `no more than ${MOST.players}`);
	else checkDealing({ alignments: [], types: [], setup }, add);
	if (setup.kind !== 'free') add('setup.kind', 'must be free: no one is dealt a role');
	if (setup.min < 2) add('setup.min', 'must be at least 2');
	if (turns.seconds > MOST.seconds) add('turns.seconds', `no more than ${MOST.seconds}`);
	return issues.list.length > before ? undefined : parts;
}

/** A bundled game, which must read cleanly: a problem is a bug in the app's own data. */
export function bundledQuick(raw: unknown): QuickRules {
	const read = readQuick(raw);
	if (!read.ok) throw new Error(`Invalid bundled game:\n${read.issues.join('\n')}`);
	return read.rules;
}
