import type { RuleConflict, StackedPick } from '#lib/core/modes/index.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/**
 * What the modes and rules being tried do to How it plays (Trevor picked B, 2026-12-22: "Try on a
 * card plays it in How it plays, which marks each step it changes and any conflict").
 */

/** A line on one step of the flowchart: who changes it, warned when two can't both have it. */
export interface FlowNote {
	text: string;
	warn: boolean;
}

/** The step each part a file sets shows on; a part not here belongs to no one step. */
const STEPS: Record<string, string> = {
	'game.types': 'setup',
	'game.setup': 'setup',
	pool: 'setup',
	restricted: 'setup',
	counts: 'setup',
	assignment: 'deal',
	setupModifiers: 'setup',
	duplicates: 'setup',
	forced: 'setup',
	bluffs: 'setup',
	'game.host': 'night',
	'game.night': 'night',
	'game.day': 'day',
	'game.nominations': 'day',
	'game.communication': 'day',
	privateMessages: 'day',
	daySteps: 'day',
	'game.death': 'death',
	deaths: 'death',
	'game.alignments': 'alignments',
	winConditions: 'alignments'
};

/** Every part a file changes, as a conflict names it: `game.<part>`, or a setup part's name. */
export const partsSet = (pick: StackedPick): string[] => [
	...(pick.kind === 'special-rule' ? [] : Object.keys(pick.game ?? {}).map((p) => `game.${p}`)),
	...Object.keys(pick.setup)
];

/** The line for each step the picks change, by step. The earlier of two that conflict keeps it. */
export function flowNotes(
	picks: readonly StackedPick[],
	conflicts: readonly RuleConflict[]
): Record<string, FlowNote> {
	const notes: Record<string, FlowNote> = {};
	for (const step of new Set(Object.values(STEPS))) {
		const kept: string[] = [];
		const lost: string[] = [];
		for (const pick of picks) {
			const parts = partsSet(pick).filter((p) => STEPS[p] === step);
			if (!parts.length) continue;
			const plays = parts.some((p) => !conflicts.some((c) => c.part === p && c.ids[1] === pick.id));
			(plays ? kept : lost).push(pick.name);
		}
		if (!kept.length) continue;
		notes[step] = {
			text: lost.length
				? t('modes.designer.triedOver', { kept: kept.join(', '), lost: lost.join(', ') })
				: kept.join(', '),
			warn: lost.length > 0
		};
	}
	return notes;
}
