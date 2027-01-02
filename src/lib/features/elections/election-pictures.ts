/**
 * The pictures on an election game's table: its file's own, else the app's for what every game of
 * this kind has (a vote, a power). Cards, roles and offices have none until their file gives one.
 */
import { ICONS_PATH } from '#lib/core/data/icons.ts';
import type { ElectionParts } from '#lib/core/data/ruleset/read-election.ts';
import { cardsOf, roleOf, type Power } from '#lib/core/elections/rules.ts';

type Pictured = keyof NonNullable<ElectionParts['election']['pictures']>;

const emoji = (name: string) => `${ICONS_PATH}/emoji/${name}.svg`;
const READY: Partial<Record<Pictured, string>> = {
	yes: emoji('thumbs-up'),
	no: emoji('raised-hand'),
	failTrack: emoji('warning'),
	investigate: emoji('magnifying-glass-tilted-left'),
	specialElection: emoji('crown'),
	peek: emoji('eyes'),
	execute: emoji('door')
};
/** The last space of a track, which wins. */
export const WIN_PICTURE = emoji('trophy');

export const pictureOf = ({ election }: ElectionParts, what: Pictured): string | undefined =>
	election.pictures?.[what] || READY[what];

export const powerPicture = (rules: ElectionParts, power: Power): string | undefined =>
	pictureOf(rules, power === 'special-election' ? 'specialElection' : power);

export const cardPicture = (rules: ElectionParts, card: string): string | undefined =>
	cardsOf(rules).find((c) => c.id === card)?.image;

export const rolePicture = (rules: ElectionParts, role: string): string | undefined =>
	roleOf(rules, role)?.image;
