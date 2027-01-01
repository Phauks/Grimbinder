/**
 * What players may do in the call by the game's rules and the Storyteller's choices, for Room
 * Settings (CallSwitch): whom they may message privately, and the night's switches
 * (NightSwitches), as each side of a game has them.
 */
import type { NightWay, PrivateWith } from '#lib/core/data/ruleset/parts/communication.ts';
import { hasNights } from '#lib/core/data/ruleset/round-names.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import {
	byText,
	chosenRules,
	mayChangeNight,
	nightHas,
	withPrivateWith,
	type SeenChoices,
	type TalkChoices
} from '#lib/core/sync/night-talk.ts';
import { placesSeen, type Communication } from '#lib/core/sync/room-voice.ts';
import type { SlowGame } from '#lib/core/sync/slow-game.ts';

export interface NightTalk {
	on: (way: NightWay) => boolean;
	/** The game lets its Storyteller change it. */
	allowed: (way: NightWay) => boolean;
	/** None where they are only seen. */
	change?: (way: NightWay, on: boolean) => void;
	/** Whom players may message privately, day and night. */
	privateWith: PrivateWith;
	/** None where it is only seen. */
	changePrivateWith?: (who: PrivateWith) => void;
}

/** What people outside a place or a private talk see of it, and the Storyteller's change to it (Places). */
export interface Outside {
	/** None for private talks where the game has none by day. */
	seen: SeenChoices;
	change: (seen: SeenChoices) => void;
}

/** The Storyteller's: the game's rules, with what they chose for this game over them. */
export function outsideOf(
	ruleset: Ruleset,
	choices: TalkChoices,
	save: (choices: TalkChoices) => void
): Outside {
	const rules = chosenRules(ruleset.communication, choices);
	const talks = rules.talksDay ?? 'off';
	return {
		seen: { places: placesSeen(rules), ...(talks !== 'off' && { talks }) },
		change: (seen) => save({ seen: { ...choices.seen, ...seen } })
	};
}

/**
 * The Storyteller's: the game's rules, with what they chose for this game over them. `byRule` is
 * whom its game mode or a special rule lets players message.
 */
export function nightTalkOf(
	ruleset: Ruleset,
	choices: TalkChoices & { readonly slow?: SlowGame },
	save: (choices: TalkChoices) => void,
	byRule?: PrivateWith
): NightTalk {
	const rules = chosenRules(ruleset.communication, choices, byRule);
	// What the night's own switch follows.
	const own = choices.slow ? byText(ruleset.communication) : ruleset.communication;
	const game = withPrivateWith(own, rules.day.private);
	return {
		on: (way) => nightHas(rules, way),
		allowed: (way) => hasNights(ruleset) && mayChangeNight(game, way),
		change: (way, on) => save({ atNight: { ...choices.atNight, [way]: on } }),
		privateWith: rules.day.private,
		changePrivateWith: (privateWith) => save({ privateWith })
	};
}

/** A player's: what the room keeps to now, told with the call. */
export function nightTalkSeen(rules: Communication | undefined): NightTalk {
	return {
		on: (way) => !!rules && nightHas(rules, way),
		allowed: () => false,
		privateWith: rules?.day.private ?? 'none'
	};
}
