/**
 * Everything the app reads about one of the main game's characters, gathered from each data file that
 * holds a piece of it, for the Character reference's Data view (Trevor, 2026-10-28: "a button
 * to show all information our app would use to use the character"). Each piece keeps the
 * file it comes from, so the view shows where to change it. Built at runtime from the same
 * data the app runs on, never a copy.
 *
 * What is not here: rules code that still names a character instead of reading its rules
 * block, which is code and not data.
 */
import type { GameData } from '#lib/core/data/game-data.ts';
import { jinxesFor } from '#lib/core/data/jinxes.ts';
import type { CharacterId } from '#lib/core/data/types.ts';

/** The pieces, in the order shown: the character first. */
export const CHARACTER_DATA_PARTS = [
	'character',
	'rules',
	'nightSheet',
	'jinxes',
	'icons'
] as const;
export type CharacterDataPart = (typeof CHARACTER_DATA_PARTS)[number];

export interface CharacterDataSource {
	part: CharacterDataPart;
	/** The file it is read from, as a path in the repository. */
	file: string;
	/** What that file holds for this character; `null` when it holds nothing for it. */
	data: unknown;
}

export interface CharacterData {
	id: CharacterId;
	sources: CharacterDataSource[];
}

const GAME_FILE = 'src/lib/core/data/games/last-orders.game.json';
const FILES: Readonly<Record<CharacterDataPart, string>> = {
	character: GAME_FILE,
	rules: GAME_FILE,
	nightSheet: GAME_FILE,
	jinxes: GAME_FILE,
	icons: GAME_FILE
};

/** 1-based place on the night sheet, counting Dusk as #1 (as the reference table shows it). */
function sheetPlace(list: readonly string[], id: CharacterId): number | null {
	const i = list.indexOf(id);
	return i < 0 ? null : i + 1;
}

/** Every piece of data for `id`, or undefined when the game has no such character. */
export function characterData(data: GameData, id: CharacterId): CharacterData | undefined {
	const character = data.byId.get(id);
	if (!character) return undefined;
	const { rules, image, imageColour, ...rest } = character;
	const pieces: Record<CharacterDataPart, unknown> = {
		character: rest,
		rules: rules ?? null,
		nightSheet: {
			firstNight: sheetPlace(data.nightSheet.firstNight, id),
			otherNight: sheetPlace(data.nightSheet.otherNight, id)
		},
		jinxes: jinxesFor(data.jinxes, id),
		icons: image === undefined ? null : { image, imageColour }
	};
	return {
		id,
		sources: CHARACTER_DATA_PARTS.map((part) => ({
			part,
			file: FILES[part],
			data: pieces[part]
		}))
	};
}

/** The whole of it as one JSON file: each piece under its name, with the file it came from. */
export function characterDataFile(data: CharacterData): Record<string, unknown> {
	const out: Record<string, unknown> = { id: data.id };
	for (const { part, file, data: value } of data.sources) out[part] = { file, data: value };
	return out;
}
