/**
 * What a player says about themselves on their profile (Trevor, 2026-11-01): their pronouns,
 * tag-line and any details they add, such as "Favorite script", and the achievements they show
 * (2026-12-18). All optional: a profile with none shows
 * no rows for them. Sent with their avatar and laurel when they join a room, so the Storyteller
 * and the town see them on the player's profile.
 */

import { stoppedIn, stoppedInTyped } from '../words/stopped-words.ts';

/** One detail a player adds to their profile: a label and their own words. */
export interface ProfileDetail {
	label: string;
	text: string;
}

/**
 * An earned achievement a player chose to show on their profile (Trevor, 2026-12-18: "let you
 * display that achievement on your profile if you wanted to"): its name, its set's name, the game
 * the set is for and the character it pictures, so others see it without having the set.
 */
export interface ShownAchievement {
	name: string;
	set: string;
	game: string;
	character?: string;
}

/** The words a player shares on their profile; each part is left out when they wrote none. */
export interface ProfileWords {
	/** Their pronouns in their own words, such as "they/them" (Trevor, 2026-12-22). */
	pronouns?: string;
	tagline?: string;
	details?: ProfileDetail[];
	achievements?: ShownAchievement[];
}

/** The longest pronouns kept: room for several, such as "she/they, any with friends". */
export const MAX_PRONOUNS = 30;
/** One tap each where pronouns are set; anyone may write their own instead. */
export const PRONOUN_SUGGESTIONS = ['she/her', 'he/him', 'they/them'] as const;
/** The longest tag-line kept. */
export const MAX_TAGLINE = 200;
/** The most details a profile holds. */
export const MAX_DETAILS = 8;
export const MAX_DETAIL_LABEL = 30;
export const MAX_DETAIL_TEXT = 60;
/** The most achievements a profile shows. */
export const MAX_SHOWN_ACHIEVEMENTS = 6;
const MAX_ACHIEVEMENT_NAME = 60;
const MAX_ID = 60;

/**
 * Suggested labels for a new detail (Trevor, 2026-11-01: "Favorite Script", "Favorite
 * Character Type", etc.); a player may write their own instead.
 */
export const DETAIL_SUGGESTIONS = [
	'Favorite script',
	'Favorite character',
	'Favorite character type',
	'Home group',
	'Playing since'
] as const;

/** One line of text, trimmed, with runs of spaces and line breaks made one space. */
function line(raw: unknown, max: number): string | undefined {
	if (typeof raw !== 'string') return undefined;
	const text = raw.replace(/\s+/g, ' ').trim().slice(0, max).trim();
	return text || undefined;
}

export function parsePronouns(raw: unknown): string | undefined {
	return line(raw, MAX_PRONOUNS);
}

export function parseTagline(raw: unknown): string | undefined {
	return line(raw, MAX_TAGLINE);
}

/** Details as kept or sent; any without both a label and text is dropped, and extras past the limit. */
export function parseDetails(raw: unknown): ProfileDetail[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const details: ProfileDetail[] = [];
	for (const item of raw) {
		if (details.length >= MAX_DETAILS) break;
		if (typeof item !== 'object' || item === null) continue;
		const { label: rawLabel, text: rawText } = item as Record<string, unknown>;
		const label = line(rawLabel, MAX_DETAIL_LABEL);
		const text = line(rawText, MAX_DETAIL_TEXT);
		if (label && text) details.push({ label, text });
	}
	return details.length ? details : undefined;
}

/** Shown achievements as sent; any without a name, set or game is dropped, and extras. */
export function parseShownAchievements(raw: unknown): ShownAchievement[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const shown: ShownAchievement[] = [];
	for (const item of raw) {
		if (shown.length >= MAX_SHOWN_ACHIEVEMENTS) break;
		if (typeof item !== 'object' || item === null) continue;
		const fields = item as Record<string, unknown>;
		const name = line(fields.name, MAX_ACHIEVEMENT_NAME);
		const set = line(fields.set, MAX_ACHIEVEMENT_NAME);
		const game = line(fields.game, MAX_ID);
		const character = line(fields.character, MAX_ID);
		if (name && set && game) shown.push({ name, set, game, ...(character ? { character } : {}) });
	}
	return shown.length ? shown : undefined;
}

/**
 * A part of a profile as others may see it: none with a word the app stops (core/words). The app
 * says so when it is saved; this is for one saved some other way.
 */
export function mayShow<T>(part: T | undefined): T | undefined {
	return stoppedInTyped(part) ? undefined : part;
}

/** Everything a profile says, from anything sent; unknown or empty parts are left out. */
export function parseProfileWords(raw: {
	pronouns?: unknown;
	tagline?: unknown;
	details?: unknown;
	achievements?: unknown;
}): ProfileWords {
	const pronouns = mayShow(parsePronouns(raw.pronouns));
	const tagline = mayShow(parseTagline(raw.tagline));
	const details = mayShow(parseDetails(raw.details));
	// The ids in these aren't words.
	const shown = parseShownAchievements(raw.achievements);
	const achievements = stoppedIn(shown) ? undefined : shown;
	return {
		...(pronouns ? { pronouns } : {}),
		...(tagline ? { tagline } : {}),
		...(details ? { details } : {}),
		...(achievements ? { achievements } : {})
	};
}

/** Whether two lists of shown achievements say the same, in the same order. */
export function sameAchievements(
	a: readonly ShownAchievement[] | undefined,
	b: readonly ShownAchievement[] | undefined
): boolean {
	if ((a?.length ?? 0) !== (b?.length ?? 0)) return false;
	return (a ?? []).every((x, i) => {
		const y = b?.[i];
		return (
			x.name === y?.name && x.set === y.set && x.game === y.game && x.character === y.character
		);
	});
}

/** Whether two sets of details say the same, in the same order. */
export function sameDetails(
	a: readonly ProfileDetail[] | undefined,
	b: readonly ProfileDetail[] | undefined
): boolean {
	if ((a?.length ?? 0) !== (b?.length ?? 0)) return false;
	return (a ?? []).every((d, i) => d.label === b?.[i]?.label && d.text === b[i]?.text);
}
