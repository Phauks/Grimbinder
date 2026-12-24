/**
 * The name of the alternative game mode a game was started in and its special rules, joined
 * with " + ", or undefined for a standard game with none. Read through the game modes feature
 * (game-mode-store, findMode); shared by the board's corner title and the Resume and History
 * lists (Trevor, 2026-10-18).
 */
import { STANDARD } from '#lib/core/modes/index.ts';
import type { GameId } from '#lib/core/model/index.ts';
import { modeOfRecord, readGameMode } from '#lib/features/modes/game-mode-store.ts';

export function gameModeName(
	gameId: GameId,
	ruleNames: readonly string[] = []
): string | undefined {
	const names = gameModeNames(gameId, ruleNames);
	return names.length ? names.join(' + ') : undefined;
}

/**
 * The same names one by one: the mode first, if it isn't Standard, then each special rule.
 * The board's corner gives each its own line (Trevor, 2026-10-19).
 */
function gameModeNames(gameId: GameId, ruleNames: readonly string[]): string[] {
	const { mode, rules } = gameModeParts(gameId, ruleNames);
	return [...(mode ? [mode] : []), ...rules];
}

/** The mode's name, unless Standard, and the rules' names apart: the corner shows or hides each. */
export function gameModeParts(
	gameId: GameId,
	ruleNames: readonly string[]
): { mode?: string; rules: string[] } {
	const record = readGameMode(gameId);
	const mode = record && record.modeId !== STANDARD.id ? modeOfRecord(record).name : undefined;
	const stacked = record?.stacked.map((m) => m.name) ?? [];
	return { ...(mode ? { mode } : {}), rules: [...stacked, ...ruleNames] };
}
