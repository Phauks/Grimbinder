import { dayLabel, nightLabel } from '#lib/features/reference/game-words.svelte.ts';
import type { GamePhase } from '#lib/core/rules/game-phase.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** "Setup", "Night 4" or "Day 3": a phase as the board, Game info and Resume all say it. */
export function phaseText(phase: GamePhase): string {
	if (phase.kind === 'setup') return t('day.setup');
	return phase.kind === 'night' ? nightLabel(phase.number) : dayLabel(phase.number);
}
