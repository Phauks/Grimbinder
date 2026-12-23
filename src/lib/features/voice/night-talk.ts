/** The night's switches in Room Settings (NightSwitches), as each side of a game has them. */
import type { NightWay } from '#lib/core/data/ruleset/parts/communication.ts';
import { hasNights } from '#lib/core/data/ruleset/round-names.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import {
	mayChangeNight,
	nightHas,
	withNightChoices,
	type NightChoices
} from '#lib/core/sync/night-talk.ts';
import type { Communication } from '#lib/core/sync/room-voice.ts';

export interface NightTalk {
	on: (way: NightWay) => boolean;
	/** The game lets its Storyteller change it. */
	allowed: (way: NightWay) => boolean;
	/** None where they are only seen. */
	change?: (way: NightWay, on: boolean) => void;
}

/** The Storyteller's: the game's rules, with what they chose for this game over them. */
export function nightTalkOf(
	ruleset: Ruleset,
	choices: NightChoices | undefined,
	save: (choices: NightChoices) => void
): NightTalk {
	const rules = withNightChoices(ruleset.communication, choices);
	return {
		on: (way) => nightHas(rules, way),
		allowed: (way) => hasNights(ruleset) && mayChangeNight(ruleset.communication, way),
		change: (way, on) => save({ ...choices, [way]: on })
	};
}

/** A player's: what the room keeps to now, told with the call. */
export function nightTalkSeen(rules: Communication | undefined): NightTalk {
	return { on: (way) => !!rules && nightHas(rules, way), allowed: () => false };
}
