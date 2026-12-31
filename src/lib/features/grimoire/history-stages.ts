/** A finished game's nights and days, as its board goes back and forward by them (HistoryStrip). */
import { samePhase, type GamePhase } from '#lib/core/rules/game-phase.ts';
import type { StageStarts } from '#lib/features/board/game-progress.ts';
import { historyStage, type HistoryItem } from './history.ts';

export interface HistoryStageEnd {
	phase: GamePhase;
	/** The cursor just after its last change: the board as the night or day left it. */
	cursor: number;
}

/**
 * The stages of a finished game, oldest first, each with where it ended (plan M187, Trevor,
 * 2026-12-24, "Replay only"): the board's replay by whole night and day steps between these.
 */
export function historyStageEnds(
	/** Newest first, as `historyItems` gives them. */
	items: readonly Pick<HistoryItem, 'at' | 'days' | 'cursor'>[],
	starts: StageStarts
): HistoryStageEnd[] {
	const ends: HistoryStageEnd[] = [];
	for (const item of items.toReversed()) {
		const phase = historyStage(item, starts);
		const last = ends.at(-1);
		if (last && samePhase(last.phase, phase)) last.cursor = item.cursor;
		else ends.push({ phase, cursor: item.cursor });
	}
	return ends;
}
