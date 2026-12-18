import type { Alignment } from '#lib/core/data/types.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { alignmentLabel } from '#lib/features/reference/game-words.svelte.ts';

/**
 * What the row over the player screen's tabs says once the game is over, the same words as
 * the Storyteller's board: on phones, and in the Storyteller's player view (Trevor, 2026-10-30).
 * A team other than good and evil (a game's third team) is named in the game's words.
 */
export function gameOverText(winner: Alignment | undefined): string {
	if (winner === undefined) return t('room.gameOver');
	if (winner === 'good') return t('room.gameOverGood');
	if (winner === 'evil') return t('room.gameOverEvil');
	return t('room.gameOverTeam', { team: alignmentLabel(winner) });
}
