/**
 * The colour a script's own character's picture is shown in (`imageColour` in its entry; Trevor,
 * 2026-12-24: "filters so we make icons blue/red/other"). The picture itself is kept as it is and
 * coloured by the device that shows it, so a script stays small, the colour can be changed or
 * taken off later, and an app that doesn't know the field shows the plain picture.
 */
import type { TeamTone } from './character-type.ts';
import type { Alignment } from './types.ts';
import { isObject, type Issues } from './validate.ts';

export interface ImageColour {
	/** `team`: the colour of the team its player is on. Otherwise one colour, as `#rrggbb`. */
	colour: string;
	/** How much of the picture's own colours it replaces, 0.1 to 1. Left out: all of them. */
	strength?: number;
	/**
	 * With `team`, what a player whose team has no colour, or who has no team, shows: `original`
	 * is the picture's own colours (Trevor, 2026-12-24: "Allow having no filter as well, if no
	 * team"). Left out: grey, or purple with no team yet.
	 */
	noTeam?: typeof NO_TEAM_ORIGINAL;
}

export const TEAM_COLOUR = 'team';
export const NO_TEAM_ORIGINAL = 'original';
export const MIN_STRENGTH = 0.1;

/** The colours offered by name. */
export const ICON_COLOURS = {
	blue: '#1f6fb8',
	red: '#b3261a',
	purple: '#7d3f98',
	gold: '#b8820f',
	green: '#2e7d3a',
	grey: '#6d6a66'
} as const;
export type IconColour = keyof typeof ICON_COLOURS;

/** Where a colour of one's own starts. */
export const FIRST_OWN_COLOUR = '#0f8a8a';

const TONE_COLOUR: Readonly<Record<TeamTone, string>> = {
	good: ICON_COLOURS.blue,
	evil: ICON_COLOURS.red,
	'team-purple': ICON_COLOURS.purple,
	'team-amber': ICON_COLOURS.gold,
	'team-green': ICON_COLOURS.green,
	'team-teal': '#0f8a8a'
};

/**
 * The colour to show, for a player on `team`, which wears `tone`. A team with no colour of its own
 * (Bar the Doors' Loners) is grey; no team yet (a Traveller before one is chosen) is purple, as
 * Travellers are; undefined is the picture's own colours, when it asks for those.
 */
export function imageColourFor(
	{ colour, noTeam }: ImageColour,
	team: Alignment | undefined,
	tone: TeamTone | undefined
): string | undefined {
	if (colour !== TEAM_COLOUR) return colour;
	if (tone) return TONE_COLOUR[tone];
	if (noTeam === NO_TEAM_ORIGINAL) return undefined;
	return team === undefined ? ICON_COLOURS.purple : ICON_COLOURS.grey;
}

const HEX = /^#[0-9a-f]{6}$/i;

/** An entry's `imageColour`; undefined, with the problem added, when it can't be read. */
export function parseImageColour(
	raw: unknown,
	path: string,
	issues: Issues
): ImageColour | undefined {
	if (!isObject(raw)) {
		issues.add(path, 'expected an object');
		return undefined;
	}
	const { colour, strength, noTeam } = raw;
	if (typeof colour !== 'string' || (colour !== TEAM_COLOUR && !HEX.test(colour))) {
		issues.add(`${path}.colour`, 'expected "team" or a colour such as "#1f6fb8"');
		return undefined;
	}
	if (
		strength !== undefined &&
		(typeof strength !== 'number' || !(strength >= MIN_STRENGTH && strength <= 1))
	) {
		issues.add(`${path}.strength`, `expected a number from ${MIN_STRENGTH} to 1`);
		return undefined;
	}
	if (noTeam !== undefined && noTeam !== NO_TEAM_ORIGINAL) {
		issues.add(`${path}.noTeam`, `expected "${NO_TEAM_ORIGINAL}", or nothing`);
		return undefined;
	}
	return {
		colour: colour.toLowerCase(),
		...(strength !== undefined && strength < 1 ? { strength } : {}),
		...(noTeam && colour === TEAM_COLOUR ? { noTeam } : {})
	};
}
