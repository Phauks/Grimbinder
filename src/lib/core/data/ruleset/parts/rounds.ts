import { about, INT, list, obj, oneOf, opt, STR } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

/** How a phase runs: like a night (the host wakes players in turn) or like a day (`PHASE_RUNS`). */
export const PHASE_RUNS = ['night', 'day'] as const;
export type PhaseRuns = (typeof PHASE_RUNS)[number];

/**
 * How the game moves through its rounds, and what each phase is called (Trevor, 2026-12-18:
 * "Allow setting specific names to a first night (Night 0, Prologue, etc.) or other nights", and
 * picked "A list of named phases": each round is the game's own phases in order, each run like a
 * night or like a day). The engine plays one phase run as a night and one run as a day each
 * round, either first, or one run as a day alone (`checkGame`): a game whose rounds open with a day
 * starts on Day 1, and each night shares the number of the day before it. With no night there is no
 * night order, and ending a round starts the next (Trevor, 2026-12-22). A game that leaves it out plays as Blood
 * on the Clocktower: Night 1, Day 1, Night 2, and its night order headed First night and Other
 * nights.
 */
export const ROUNDS = gamePart(
	about(
		'How the game moves through its rounds, and what each phase is called.',
		obj({
			phases: about(
				'Each round’s phases, in order.',
				list(
					obj({
						runs: about(
							'How it runs: like a night (the host wakes players in turn) or like a day (everyone talks and votes).',
							oneOf(PHASE_RUNS)
						),
						name: about('Its name; {number} is the round’s number (Night {number}).', STR),
						firstNumber: opt(
							about(
								'The first one’s number: 1, or 0 for a Night 0 before the first day. Later ones count on from it.',
								INT
							)
						),
						first: opt(about('The first one’s own name in place of its number (Prologue).', STR))
					})
				)
			),
			nightOrder: about(
				'The night order’s headings: the first night’s and every later night’s.',
				obj({ first: STR, other: STR })
			)
		})
	),
	{
		phases: [
			{ runs: 'night', name: 'Night {number}' },
			{ runs: 'day', name: 'Day {number}' }
		],
		nightOrder: { first: 'First night', other: 'Other nights' }
	}
);
