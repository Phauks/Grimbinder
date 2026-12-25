/** What the Icon window works on: a character's picture, its other teams' pictures, its colour. */
import {
	FIRST_OWN_COLOUR,
	ICON_COLOURS,
	ORIGINAL,
	TEAM_COLOUR,
	teamShade,
	type IconColour,
	type ImageColour
} from '#lib/core/data/image-colour.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { defaultAlignment, teamTone, type TeamTone } from '#lib/core/data/character-type.ts';
import { typeRole } from '#lib/core/data/ruleset/ports.ts';
import type { Alignment, CharacterType } from '#lib/core/data/types.ts';
import type { CharacterFields } from '#lib/core/rules/character-builder.ts';

/** The colours offered: the picture's own, its player's team's, one by name, or one's own. */
export type IconLook = 'none' | typeof TEAM_COLOUR | IconColour | 'own';
export const ICON_LOOKS: readonly IconLook[] = [
	'none',
	TEAM_COLOUR,
	...(Object.keys(ICON_COLOURS) as IconColour[]),
	'own'
];

/** A look, and the colour it has when it is one of one's own. */
export interface IconPick {
	look: IconLook;
	own: string;
}

/** A team an icon is shown for: undefined is no team, and `tone` its colour, if it has one. */
export interface IconTeam {
	id: Alignment | undefined;
	tone: TeamTone | undefined;
}

/** What is saved for a pick: its team's colour, the picture's own colours, or one colour. */
export function shadeOf({ look, own }: IconPick): string {
	if (look === 'none') return ORIGINAL;
	if (look === TEAM_COLOUR) return TEAM_COLOUR;
	return look === 'own' ? own : ICON_COLOURS[look];
}

/** The pick a saved shade is, by name when it is one of the offered ones. */
function pickOf(shade: string): IconPick {
	if (shade === ORIGINAL) return { look: 'none', own: FIRST_OWN_COLOUR };
	if (shade === TEAM_COLOUR) return { look: TEAM_COLOUR, own: FIRST_OWN_COLOUR };
	const named = Object.entries(ICON_COLOURS).find(([, hex]) => hex === shade);
	return named
		? { look: named[0] as IconColour, own: FIRST_OWN_COLOUR }
		: { look: 'own', own: shade };
}

/** Each team's pick, from the saved colour. */
export const picksFrom = (
	colour: ImageColour | undefined,
	teams: readonly IconTeam[]
): IconPick[] =>
	teams.map(({ id, tone }) => pickOf(colour ? teamShade(colour, id, tone) : ORIGINAL));

/**
 * The colour to save for the teams' picks: one for them all when they agree, else the teams' own
 * colours with the teams that differ named; undefined when every team shows the picture's own.
 */
export function colourFrom(
	picks: readonly IconPick[],
	teams: readonly IconTeam[],
	strength: number
): ImageColour | undefined {
	const shades = picks.map(shadeOf);
	const same = shades.every((shade) => shade === shades[0]);
	if (!shades.length || (same && shades[0] === ORIGINAL)) return undefined;
	const faded = strength < 1 ? { strength } : {};
	if (same) return { colour: shades[0], ...faded };
	const at = teams.findIndex(({ id }) => id === undefined);
	const noTeam = at < 0 || shades[at] === TEAM_COLOUR ? undefined : shades[at];
	const named = teams.flatMap(({ id, tone }, i): [Alignment, string][] =>
		// `noTeam` is for a team with no colour too, so one that keeps the team's look says so.
		id !== undefined && (shades[i] !== TEAM_COLOUR || (noTeam && !tone)) ? [[id, shades[i]]] : []
	);
	return {
		colour: TEAM_COLOUR,
		...faded,
		...(noTeam ? { noTeam } : {}),
		...(named.length ? { teams: Object.fromEntries(named) } : {})
	};
}

/** The icon's part of the builder's fields. */
export type IconFields = Pick<CharacterFields, 'image' | 'otherImages' | 'imageColour'>;

/** The fields with another icon, the rest as they were. */
export function withIcon(fields: CharacterFields, icon: IconFields): CharacterFields {
	const next = { ...fields, image: icon.image };
	delete next.otherImages;
	delete next.imageColour;
	if (icon.otherImages?.length) next.otherImages = icon.otherImages;
	if (icon.imageColour) next.imageColour = icon.imageColour;
	return next;
}

/**
 * The teams an icon is shown for: every team of its game, as a character can change sides, in the
 * game's order. No team comes first for a type that starts without one (a Traveller), and alone
 * for a type no player has, such as a Fabled, or a game with no teams.
 */
export function iconTeams(type: CharacterType, ruleset: Ruleset): IconTeam[] {
	const none: IconTeam = { id: undefined, tone: undefined };
	const { alignments } = ruleset;
	if (typeRole(ruleset, type) === 'rule' || !alignments.length) return [none];
	const teams = alignments.map(({ id }) => ({ id, tone: teamTone(id, ruleset) }));
	return defaultAlignment(type, ruleset) ? teams : [none, ...teams];
}
