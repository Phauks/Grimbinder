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
	 * team"), or one colour. Left out: grey, or purple with no team yet.
	 */
	noTeam?: string;
	/**
	 * Teams shown another way, by id (Trevor, 2026-12-25: "Icon color needs to enable setting for
	 * each alignment or team it is on"): `team`, `original` or one colour each.
	 */
	teams?: Readonly<Record<Alignment, string>>;
}

export const TEAM_COLOUR = 'team';
export const ORIGINAL = 'original';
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

/** What it asks for on `team`, which wears `tone`: `team`, `original` or one colour. */
export function teamShade(
	{ colour, noTeam, teams }: ImageColour,
	team: Alignment | undefined,
	tone: TeamTone | undefined
): string {
	if (team !== undefined && teams && Object.hasOwn(teams, team)) return teams[team];
	return colour === TEAM_COLOUR && !tone && noTeam ? noTeam : colour;
}

/**
 * The colour to show, for a player on `team`, which wears `tone`. A team with no colour of its own
 * (Bar the Doors' Loners) is grey; no team yet (a Traveller before one is chosen) is purple, as
 * Travellers are; undefined is the picture's own colours, when it asks for those.
 */
export function imageColourFor(
	imageColour: ImageColour,
	team: Alignment | undefined,
	tone: TeamTone | undefined
): string | undefined {
	const shade = teamShade(imageColour, team, tone);
	if (shade === ORIGINAL) return undefined;
	if (shade !== TEAM_COLOUR) return shade;
	if (tone) return TONE_COLOUR[tone];
	return team === undefined ? ICON_COLOURS.purple : ICON_COLOURS.grey;
}

const HEX = /^#[0-9a-f]{6}$/i;
const isShade = (raw: unknown): raw is string =>
	typeof raw === 'string' && (raw === TEAM_COLOUR || raw === ORIGINAL || HEX.test(raw));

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
	const { colour, strength, noTeam, teams } = raw;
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
	if (noTeam !== undefined && (!isShade(noTeam) || noTeam === TEAM_COLOUR)) {
		issues.add(`${path}.noTeam`, `expected "${ORIGINAL}" or a colour such as "#1f6fb8"`);
		return undefined;
	}
	if (teams !== undefined && !isObject(teams)) {
		issues.add(`${path}.teams`, 'expected an object');
		return undefined;
	}
	const shades: [string, string][] = [];
	for (const [team, shade] of Object.entries(teams ?? {})) {
		if (!isShade(shade)) {
			issues.add(
				`${path}.teams.${team}`,
				`expected "${TEAM_COLOUR}", "${ORIGINAL}" or a colour such as "#1f6fb8"`
			);
			return undefined;
		}
		shades.push([team, shade.toLowerCase()]);
	}
	return {
		colour: colour.toLowerCase(),
		...(strength !== undefined && strength < 1 ? { strength } : {}),
		...(noTeam && colour === TEAM_COLOUR ? { noTeam: noTeam.toLowerCase() } : {}),
		...(shades.length ? { teams: Object.fromEntries(shades) } : {})
	};
}
