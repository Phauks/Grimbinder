/**
 * The night sheet of the game being played. Clocktower's characters go by TPI's
 * (`nightsheet.json`). A game file holds its own characters, and a script made from it lists
 * only some of them: the game carries the order of them all, so a character placed after one
 * the script leaves out keeps its place in the night.
 */
import type { GameData } from '#lib/core/data/game-data.ts';
import type { NightSheet } from '#lib/core/data/types.ts';
import type { Ruleset } from '#lib/core/data/ruleset/types.ts';
import { sheetWithOwnPlaces, type PlacedCharacter } from './night-order.ts';

/** The night's marker steps, which a game's own characters are placed between. */
const MARKERS = {
	first: ['dusk', 'minioninfo', 'demoninfo', 'dawn'],
	other: ['dusk', 'dawn']
};

/** The night order of a game's own characters; none when no character says where it wakes. */
export function gameNightSheet(characters: readonly PlacedCharacter[]): NightSheet | undefined {
	const sheet: NightSheet = {
		firstNight: sheetWithOwnPlaces(MARKERS.first, 'first', characters),
		otherNight: sheetWithOwnPlaces(MARKERS.other, 'other', characters)
	};
	const placed = sheet.firstNight.length + sheet.otherNight.length;
	return placed > MARKERS.first.length + MARKERS.other.length ? sheet : undefined;
}

/** The sheet a game's nights go by: its own, or TPI's. */
export const nightSheetOf = (
	ruleset: Pick<Ruleset, 'nightSheet'> | undefined,
	data: Pick<GameData, 'nightSheet'>
): NightSheet => ruleset?.nightSheet ?? data.nightSheet;
