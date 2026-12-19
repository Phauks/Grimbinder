/**
 * A saved game's mode as it plays: the mode it was started in, with the game modes stacked on it
 * and the game's special rules folded in (combineRules), so the deal, hidden characters, Specters
 * and the Demon's bluffs all read one set of parts. The special rules are the game's own
 * (`Game.rules`, M103 step 2c); the modes are kept on this device (game-mode-store.ts).
 */
import type { CharacterId } from '#lib/core/data/index.ts';
import type { AnyDuplicates } from '#lib/core/rules/setup/bag-characters.ts';
import {
	allowedOffScript,
	modeRule,
	withRules,
	type CombinedSetup,
	type GameMode,
	type SpecialRule,
	type StackedPick
} from '#lib/core/modes/index.ts';
import { keptSpecialRules } from '#lib/core/modes/kept-files.ts';
import type { Game, GameId } from '#lib/core/model/index.ts';
import { modeOfRecord, readGameMode } from './game-mode-store.ts';
import { readExtras } from './mode-extras.ts';

/** The game's own special rules (`Game.rules` with no group). */
export function specialRulesOf(game: Pick<Game, 'rules'>): SpecialRule[] {
	return keptSpecialRules(game.rules);
}

/** The picks on the game's first mode: the game modes stacked on it, then its special rules. */
export function picksOf(game: Pick<Game, 'gameId' | 'rules'>): StackedPick[] {
	return [...(readGameMode(game.gameId)?.stacked ?? []), ...specialRulesOf(game)];
}

/**
 * The game's mode with the modes stacked on it, without its special rules: for what only a mode
 * sets (how characters are dealt, `assignment`), read before the game opens.
 */
export function keptModeOf(gameId: GameId): (GameMode & { setup: CombinedSetup }) | undefined {
	const record = readGameMode(gameId);
	return record && withRules(modeOfRecord(record), record.stacked);
}

/**
 * The game's mode with its picks; undefined for a standard game with none (no mode kept and no
 * special rule).
 */
export function gameModeOf(
	game: Pick<Game, 'gameId' | 'rules'>
): (GameMode & { setup: CombinedSetup }) | undefined {
	const record = readGameMode(game.gameId);
	const picks = picksOf(game);
	if (!record && !picks.length) return undefined;
	return withRules(modeOfRecord(record), picks);
}

/**
 * The rules a game plays by, for the screens that read a rules list (night steps, nominations,
 * abilities): the mode's own rule parts first, as a rule of its own (`modeRule`, Trevor
 * 2026-11-01: one format for modes and rules), then the picks on top, each mode's likewise. The game keeps
 * only the chosen ones (game-mode-store.ts), so the mode's never shows as a rule to turn off.
 */
export function playedRules(game: Pick<Game, 'gameId' | 'rules'>): SpecialRule[] {
	const record = readGameMode(game.gameId);
	const picks = picksOf(game);
	if (!record && !picks.length) return [];
	// A game mode stacked on the first plays its rule parts as a rule of its own, too.
	return [modeOfRecord(record), ...picks].flatMap((pick) =>
		pick.kind === 'special-rule' ? [pick] : (modeRule(pick) ?? [])
	);
}

/**
 * The characters this game's mode or rules let have several copies (Duplicate Characters,
 * Whale Buffet): every type but those named; undefined when only their own rules allow it.
 */
export function duplicatesAllowedIn(
	game: Pick<Game, 'gameId' | 'rules'>
): AnyDuplicates | undefined {
	const duplicates = gameModeOf(game)?.setup.duplicates;
	return duplicates?.kind === 'allowed' ? { notTypes: duplicates.notTypes } : undefined;
}

/** The characters this game's rules put in play from off the script (+1, Infinite Possibilities). */
export function allowedOffScriptIn(game: Pick<Game, 'gameId' | 'rules'>): ReadonlySet<CharacterId> {
	const mode = gameModeOf(game);
	return mode ? allowedOffScript(mode, readExtras(game.gameId) ?? []) : new Set();
}
