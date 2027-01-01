/**
 * What players may do at night in online play, one choice each (Trevor, 2026-12-23: "Create
 * granular controls for what can happen at night, enabled or disable able depending on what game
 * allows"). The game's communication part says how its nights are and which of these its
 * Storyteller may change; the Storyteller's choices are put over it before it goes to the room,
 * which keeps every phone to it (room-voice.ts). The Storyteller can always be written to, and
 * can always call players to talk.
 *
 * Whom players may message privately is one choice for day and night (Trevor, 2026-12-24: "Allow
 * setting so players can only send private messages to their neighbors", his pick "A: one
 * choice"): the game's, a game mode's or special rule's over it, then the Storyteller's.
 */
import {
	NIGHT_WAYS,
	PRIVATE_WITH,
	SEEN_OUTSIDE,
	type NightWay,
	type PrivateWith,
	type SeenOutside
} from '#lib/core/data/ruleset/parts/communication.ts';
import type { SlowGame } from './slow-game.ts';
import type { Communication, VoicePhase } from './room-voice.ts';

/** The Storyteller's own choices; one left out is as the game says. */
export type NightChoices = Partial<Record<NightWay, boolean>>;

/** Whether players have `way` among themselves in this phase, with no call from the Storyteller. */
function has(rules: Communication, phase: VoicePhase, way: NightWay): boolean {
	if (way === 'private') return rules[phase].private !== 'none';
	if (way === 'talks')
		return ((phase === 'day' ? rules.talksDay : rules.talksNight) ?? 'off') !== 'off';
	return rules[phase][way] === 'open';
}

/** Whether players have `way` at night. */
export const nightHas = (rules: Communication, way: NightWay): boolean => has(rules, 'night', way);

/** Whether the game lets its Storyteller change `way` at night. */
export function mayChangeNight(rules: Communication, way: NightWay): boolean {
	if (rules.nightChoices && !rules.nightChoices.includes(way)) return false;
	return has(rules, 'day', way) || has(rules, 'night', way);
}

/** `rules` with `way` turned on or off at night: on as it is by day, off for all but the Storyteller. */
function turned(rules: Communication, way: NightWay, on: boolean): Communication {
	// Who is off talking stays hidden: at a table, eyes are closed.
	if (way === 'talks') return { ...rules, talksNight: on ? 'hidden' : 'off' };
	const night =
		way === 'private'
			? { ...rules.night, private: on ? rules.day.private : ('none' as const) }
			: { ...rules.night, [way]: on ? 'open' : 'call' };
	return { ...rules, night };
}

/** The game's rules with the Storyteller's choices for the night, where the game allows them. */
export function withNightChoices(rules: Communication, choices: NightChoices = {}): Communication {
	return NIGHT_WAYS.reduce((now, way) => {
		const on = choices[way];
		if (on === undefined || on === nightHas(rules, way) || !mayChangeNight(rules, way)) return now;
		return turned(now, way, on);
	}, rules);
}

/**
 * `rules` with private messages going to `who`, by day and on any night that has them; as they
 * are when nobody chose.
 */
export function withPrivateWith(rules: Communication, who: PrivateWith | undefined): Communication {
	if (who === undefined) return rules;
	const night = rules.night.private === 'none' ? 'none' : who;
	return {
		...rules,
		day: { ...rules.day, private: who },
		night: { ...rules.night, private: night }
	};
}

/** What the Storyteller lets people elsewhere see of those in a place or a private talk by day. */
export interface SeenChoices {
	places?: SeenOutside;
	talks?: SeenOutside;
}

/** The game's rules with the Storyteller's `seen` over them: talks at night stay as they are. */
export function withSeen(rules: Communication, seen: SeenChoices = {}): Communication {
	if (!seen.places && !seen.talks) return rules;
	const talks = (rules.talksDay ?? 'off') !== 'off' && seen.talks;
	return {
		...rules,
		...(seen.places && { placesSeen: seen.places }),
		...(talks && { talksDay: talks })
	};
}

/** Choices read from storage, each checked on its own; none when there is nothing to keep. */
export function cleanSeen(raw: unknown): SeenChoices | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const r = raw as Record<string, unknown>;
	const places = SEEN_OUTSIDE.find((seen) => seen === r.places);
	const talks = SEEN_OUTSIDE.find((seen) => seen === r.talks);
	return places || talks ? { ...(places && { places }), ...(talks && { talks }) } : undefined;
}

/** What the Storyteller chose for one game over what it says (Room Settings). */
export interface TalkChoices {
	atNight?: NightChoices;
	privateWith?: PrivateWith;
	/** What people outside a place or a private talk see of it (Places). */
	seen?: SeenChoices;
}

/** The game's rules for one played by text over days: it has no call, so no private talks either. */
export function byText(rules: Communication): Communication {
	const typed = { voice: 'off', video: 'off' } as const;
	return {
		...rules,
		day: { ...rules.day, ...typed },
		night: { ...rules.night, ...typed },
		talksDay: 'off',
		talksNight: 'off'
	};
}

/**
 * How people may talk in one game: its own rules, then whom a game mode or special rule lets
 * players message (`byRule`), then the Storyteller's choices. A slow game is by text (plan M198).
 */
export function chosenRules(
	rules: Communication,
	choices: TalkChoices & { readonly slow?: SlowGame },
	byRule?: PrivateWith
): Communication {
	const who = choices.privateWith ?? byRule;
	const all = choices.slow ? byText(rules) : rules;
	return withNightChoices(withSeen(withPrivateWith(all, who), choices.seen), choices.atNight);
}

/** Whom players may message, read from storage; none when it isn't one of the choices. */
export const cleanPrivateWith = (raw: unknown): PrivateWith | undefined =>
	PRIVATE_WITH.find((who) => who === raw);

/** Choices read from storage: each checked on its own; none when there is nothing to keep. */
export function cleanNightChoices(raw: unknown): NightChoices | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const r = raw as Record<string, unknown>;
	const kept = NIGHT_WAYS.filter((way) => typeof r[way] === 'boolean');
	return kept.length ? Object.fromEntries(kept.map((way) => [way, r[way]])) : undefined;
}
