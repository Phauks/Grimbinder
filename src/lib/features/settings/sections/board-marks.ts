import type { GameFeature, GameFeatures } from '#lib/core/data/ruleset/features.ts';
import type { IconSlot } from '#lib/ui/icons/catalogue.ts';

/**
 * The icons that mark a seat or a vote on the board: chosen in the game pane's Theme beside the
 * real board, not in Settings > Icons (Trevor, 2026-11-18). Each with what a game needs for its
 * screen to draw it, so a game without it has no such choice (Trevor, 2027-01-02).
 */
const MARKS = {
	alive: ['storyteller', 'death'],
	dead: ['death'],
	ghostVote: ['ghostVote'],
	poisoned: ['characters'],
	drunk: ['characters'],
	protected: ['characters'],
	night: ['storyteller', 'night'],
	day: ['storyteller'],
	vote: ['vote'],
	exile: ['storyteller', 'vote'],
	nominator: ['nominations'],
	nominated: ['nominations']
} as const satisfies Partial<Record<IconSlot, readonly GameFeature[]>>;

export const BOARD_MARKS = Object.keys(MARKS) as readonly IconSlot[];

/** The marks a game with these features draws. */
export const marksOf = (features: GameFeatures): readonly IconSlot[] =>
	(Object.keys(MARKS) as (keyof typeof MARKS)[]).filter((mark) =>
		MARKS[mark].every((feature) => features.has(feature))
	);
