/**
 * What the app says aloud for each night step when it runs the game itself (Host: The app,
 * Trevor 2026-12-17: "Having it run the game could be interesting as well"). A step is read in
 * two parts with time to act between them: the lines that wake its players, then the lines that
 * send them back to sleep. Our own words, built from the step and the character's ability, so a
 * script's characters need nothing more.
 */
import { CADENCE, type Cadence } from '#lib/core/voice/narrator-voice.ts';
import type { NightStep } from './night-order.ts';

export interface NarratedStep {
	/** The step's id, as the night order has it. */
	id: string;
	/** Who it calls, for the line that says who is next; none for Dusk and Dawn. */
	name?: string;
	/** Read before the players act. */
	wake: string[];
	/** Seconds the players have to act, counted down after `wake`. */
	seconds: number;
	/** Read once their time is up. */
	sleep: string[];
}

/**
 * The step read aloud, or nothing for a step no one is woken for (a Storyteller's own note).
 * Its players get as long to act as the game says (its `narrator` part).
 */
export function narrateStep(
	step: NightStep,
	{ act }: Pick<Cadence, 'act'> = CADENCE
): NarratedStep | undefined {
	if (step.kind === 'marker') {
		if (step.id === 'dusk') {
			return {
				id: step.id,
				wake: ['Night falls. Everyone, close your eyes.'],
				seconds: 0,
				sleep: []
			};
		}
		if (step.id === 'dawn') {
			return {
				id: step.id,
				wake: ['Morning comes. Everyone, open your eyes.'],
				seconds: 0,
				sleep: []
			};
		}
		return undefined;
	}
	const character = step.character;
	if (!character) return undefined;
	const name = step.title ?? character.name;
	return {
		id: step.id,
		name,
		wake: [`${name}, open your eyes.`, character.ability].filter((line) => line.trim() !== ''),
		seconds: act,
		sleep: [`${name}, close your eyes.`]
	};
}

/** Tonight's steps as the app reads them, in order. */
export function narrateNight(steps: readonly NightStep[], cadence?: Cadence): NarratedStep[] {
	return steps.flatMap((step) => narrateStep(step, cadence) ?? []);
}

/**
 * Every line a game's nights read, for its designer: the first night's steps, with each step only
 * later nights have after the one it follows there.
 */
export function everyNight(
	first: readonly NarratedStep[],
	other: readonly NarratedStep[]
): NarratedStep[] {
	const all = [...first];
	other.forEach((step, at) => {
		if (all.some((s) => s.id === step.id)) return;
		const before = other[at - 1];
		all.splice(before ? all.findIndex((s) => s.id === before.id) + 1 : 0, 0, step);
	});
	return all;
}
