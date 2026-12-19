import { STANDARD, type GameMode, type SpecialRule } from '#lib/core/modes/index.ts';
import type { Game } from '#lib/core/model/index.ts';
import { picksOf } from './game-mode.ts';
import { modeOfRecord, readGameMode } from './game-mode-store.ts';

/**
 * The game's mode and special rules that set a part, so a screen one of them opens can show
 * them at its top (Trevor, 2026-10-23: "always show the associated rule that spawned the
 * screen"). Each is tested whole, by its parts or rules block. The mode counts only when it isn't Standard; rules keep the order chosen.
 */
export function spawnedBy(
	game: Pick<Game, 'gameId' | 'rules'>,
	has: (file: GameMode | SpecialRule) => boolean
): (GameMode | SpecialRule)[] {
	const mode = modeOfRecord(readGameMode(game.gameId));
	return [
		...(mode.id !== STANDARD.id && has(mode) ? [mode] : []),
		...picksOf(game).filter((rule) => has(rule))
	];
}
