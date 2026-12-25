/** What the Icon window works on: a character's picture, its other teams' pictures, its colour. */
import {
	ICON_COLOURS,
	NO_TEAM_ORIGINAL,
	TEAM_COLOUR,
	type IconColour,
	type ImageColour
} from '#lib/core/data/image-colour.ts';
import type { AlignmentRule, Ruleset } from '#lib/core/data/ruleset/types.ts';
import { defaultAlignment } from '#lib/core/data/character-type.ts';
import { typeRole } from '#lib/core/data/ruleset/ports.ts';
import type { CharacterType } from '#lib/core/data/types.ts';
import type { CharacterFields } from '#lib/core/rules/character-builder.ts';

/** The colours offered: the picture's own, its player's team's, one by name, or one's own. */
export type IconLook = 'none' | typeof TEAM_COLOUR | IconColour | 'own';
export const ICON_LOOKS: readonly IconLook[] = [
	'none',
	TEAM_COLOUR,
	...(Object.keys(ICON_COLOURS) as IconColour[]),
	'own'
];

/** The look a saved colour is, by name when it is one of the offered ones. */
export function lookOf(colour: ImageColour | undefined): IconLook {
	if (!colour) return 'none';
	if (colour.colour === TEAM_COLOUR) return TEAM_COLOUR;
	const named = Object.entries(ICON_COLOURS).find(([, hex]) => hex === colour.colour);
	return (named?.[0] as IconColour | undefined) ?? 'own';
}

/**
 * What is saved for a look: `own` is the colour a look of one's own has, and `plainNoTeam` keeps
 * the picture's own colours in its team's look when there is no team.
 */
export function colourOf(
	look: IconLook,
	own: string,
	strength: number,
	plainNoTeam = false
): ImageColour | undefined {
	if (look === 'none') return undefined;
	const colour = look === TEAM_COLOUR ? TEAM_COLOUR : look === 'own' ? own : ICON_COLOURS[look];
	return {
		colour,
		...(strength < 1 ? { strength } : {}),
		...(look === TEAM_COLOUR && plainNoTeam ? { noTeam: NO_TEAM_ORIGINAL } : {})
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
 * The teams an icon is shown for: the type's own and the next one of its game, in the game's
 * order. Undefined is no team: first for a type that starts without one (a Traveller), and alone
 * for a type no player has, such as a Fabled, or a game with no teams.
 */
export function iconTeams(type: CharacterType, ruleset: Ruleset): (AlignmentRule | undefined)[] {
	const { alignments } = ruleset;
	if (typeRole(ruleset, type) === 'rule' || !alignments.length) return [undefined];
	const own = alignments.findIndex((a) => a.id === defaultAlignment(type, ruleset));
	if (own > 1) return [alignments[0], alignments[own]];
	return [...(own < 0 ? [undefined] : []), ...alignments.slice(0, 2)];
}
