/**
 * Where in a game a test's steps and checks are (`format.ts`), as the game part the Game
 * designer's flowchart draws them under: the deal (`setup`), a phase (`day`, `night`), what a
 * death does (`death`) or how the game ends (`alignments`). A step or check of no one part,
 * such as a reminder or a character's own rule, has none.
 */
import { isCheck, type Check, type Step } from './format.ts';

const STEP_PARTS: Readonly<Record<string, string>> = {
	dies: 'death',
	nominate: 'day',
	nomineeChose: 'day',
	votes: 'day',
	execute: 'day',
	newDay: 'day',
	dusk: 'night'
};

/** A probe's id names its part first (`night.steps`, `game.ends`). */
const PROBE_PARTS: Record<string, string> = {
	setup: 'setup',
	day: 'day',
	night: 'night',
	death: 'death',
	game: 'alignments'
};

export function flowPartOf(entry: Step<string> | Check<string>): string | undefined {
	if (!isCheck(entry)) return STEP_PARTS[entry.step];
	const [head, rest] = entry.probe.split('.', 2);
	return rest === undefined ? undefined : PROBE_PARTS[head];
}
