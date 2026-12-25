/**
 * What a mode or rule file is, from its parts alone (Trevor, 2026-11-01: one format for game
 * modes and special rules, labelled by the app). A file that sets up or deals the whole game
 * is a game mode, of which a game has one; any other only adds to a game, so it is a special
 * rule and several can stack. A `kind` written in the file is not read for this.
 */
import { GAME_PARTS, type GamePartKey } from '#lib/core/data/ruleset/parts/index.ts';
import { isObject } from '#lib/core/data/validate.ts';
import {
	RULE_ONLY_SECTIONS,
	WHOLE_GAME_SECTIONS,
	type GameMode,
	type RuleSetup,
	type SpecialRule,
	type WholeGameSection
} from './types.ts';

/** A whole game, a game mode (one per game) or a special rule (any number stack). */
export type FileKind = 'game' | 'game-mode' | 'special-rule';

/** Pools that keep the chosen script, which a special rule may set. */
const SCRIPT_POOLS: readonly unknown[] = ['script', 'script-plus-hidden'];

/** The parts that make this file a game mode, in the guide's order (`pool` for a pool of its own). */
export function wholeGamePartsOf(file: unknown): (WholeGameSection | 'pool')[] {
	const setup = isObject(file) && isObject(file.setup) ? file.setup : {};
	const found: (WholeGameSection | 'pool')[] = [];
	if (isObject(setup.pool) && !SCRIPT_POOLS.includes(setup.pool.kind)) found.push('pool');
	for (const part of WHOLE_GAME_SECTIONS) if (setup[part] !== undefined) found.push(part);
	return found;
}

/**
 * A file that sets the parts of a game (`game`) and names no game it changes is a game of its
 * own. Any other is a game mode when it sets up the whole game or changes a part of the game,
 * else a special rule.
 */
export function fileKind(file: unknown): FileKind {
	if (isObject(file) && isObject(file.game) && file.games === undefined) return 'game';
	return wholeGamePartsOf(file).length > 0 || gamePartsOf(file).length > 0
		? 'game-mode'
		: 'special-rule';
}

/** The parts of its game a file changes (`game`), in the order the game lists them. */
export function gamePartsOf(file: unknown): GamePartKey[] {
	const game = isObject(file) && isObject(file.game) ? file.game : {};
	return (Object.keys(GAME_PARTS) as GamePartKey[]).filter((part) => game[part] !== undefined);
}

/**
 * A game mode's rule parts, bluffs and rules block as a special rule of its own (same id and name), for
 * the screens that read a game's rules list (night wakes, nominations, abilities). Undefined
 * when the mode sets none of them.
 */
export function modeRule(mode: GameMode): SpecialRule | undefined {
	const setup = Object.fromEntries(
		([...RULE_ONLY_SECTIONS, 'bluffs'] as const).flatMap((part) =>
			mode.setup[part] === undefined ? [] : [[part, mode.setup[part]]]
		)
	) as RuleSetup;
	if (Object.keys(setup).length === 0 && !mode.rules) return undefined;
	return {
		kind: 'special-rule',
		id: mode.id,
		name: mode.name,
		games: mode.games,
		sources: mode.sources,
		setup,
		...(mode.rules ? { rules: mode.rules } : {})
	};
}

/**
 * Whether loaded JSON is a game, mode or rule file, and which kind (Import takes them beside
 * scripts): an object that names its kind or carries a `revision` (or the older `format`), with no
 * other kind named, labelled by its parts (`fileKind`). One with no `setup` yet still reads as
 * one, so its problems are listed. A script is a list, and a single character has none of the
 * three, so neither reads as one.
 */
export function modeFileKind(json: unknown): FileKind | undefined {
	if (typeof json !== 'object' || json === null || Array.isArray(json)) return undefined;
	const file = json as Record<string, unknown>;
	if (Array.isArray(file.setup)) return undefined;
	const numbered = typeof file.revision === 'number' || typeof file.format === 'number';
	if (file.kind === undefined ? !numbered : !FILE_KINDS.includes(file.kind)) return undefined;
	return fileKind(file);
}

const FILE_KINDS: readonly unknown[] = ['game', 'game-mode', 'special-rule'] satisfies FileKind[];
