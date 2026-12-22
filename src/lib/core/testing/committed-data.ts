/**
 * Test support only (never import from app code): the TPI data committed in static/data,
 * loaded with the same parsers the app uses. The characters' tests files (item-tests/) and the
 * tests in src/lib/core/rules read characters and jinxes from here.
 * Uses `node:fs`, so `src/lib/core/testing/` is excluded from the Worker typecheck.
 */
import { readFileSync } from 'node:fs';
import { loadGameData, type GameData } from '#lib/core/data/game-data.ts';
import type { Character, CharacterId } from '#lib/core/data/index.ts';

const dataDir = new URL('../../../../static/data/', import.meta.url);

/** Parsed JSON of a file in static/data. */
export function readDataFile(file: string): unknown {
	return JSON.parse(readFileSync(new URL(file, dataDir), 'utf8'));
}

let cached: GameData | undefined;

export function committedGameData(): GameData {
	cached ??= loadGameData({
		roles: readDataFile('roles.json'),
		jinxes: readDataFile('jinxes.json'),
		nightsheet: readDataFile('nightsheet.json')
	});
	if (process.env.GRIM_PARITY) cached = asCustom(cached);
	return cached;
}

/**
 * The parity run (M57, vitest.parity.config.ts): every official character as a custom one. No
 * edition and no place on TPI's night sheet; its rules block already travels on the character,
 * as a script's custom character's `rules` does. TPI's jinx texts stay: a script's own jinxes
 * carry the same words, and their rules are in the characters' blocks.
 */
function asCustom(data: GameData): GameData {
	if (data.characters.every((c) => c.edition === undefined)) return data;
	const characters = data.characters.map((c): Character => {
		const custom: Character = { ...c };
		delete custom.edition;
		return custom;
	});
	const markers = (night: readonly string[]) => night.filter((id) => !data.byId.has(id));
	return {
		...data,
		characters,
		byId: new Map(characters.map((c) => [c.id, c])),
		nightSheet: {
			firstNight: markers(data.nightSheet.firstNight),
			otherNight: markers(data.nightSheet.otherNight)
		}
	};
}

/**
 * Every official character by id, each carrying its rules block, to pass where a reader takes
 * `characters`. In the parity run each is a custom character (M57).
 */
export function committedCharacters(): ReadonlyMap<CharacterId, Character> {
	return committedGameData().byId;
}

/** An official character by id; throws if roles.json has no such character. */
export function committedCharacter(id: CharacterId): Character {
	const character = committedGameData().byId.get(id);
	if (!character) throw new Error(`roles.json has no character "${id}"`);
	return character;
}
