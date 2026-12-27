/**
 * The main game's characters, jinxes and night order as the engine reads them, from its file
 * (`games/last-orders.game.json`). A script's own characters come on top of these.
 */
import { indexJinxes, type JinxIndex } from './jinxes.ts';
import { NIGHT_MARKERS, type Character, type CharacterId, type NightSheet } from './types.ts';

export interface GameData {
	/** Every one of its characters, in its file's order. */
	characters: readonly Character[];
	byId: ReadonlyMap<CharacterId, Character>;
	jinxes: JinxIndex;
	nightSheet: NightSheet;
}

/** With no characters at all: a script then has only its own. */
export const NO_GAME_DATA: GameData = {
	characters: [],
	byId: new Map(),
	jinxes: indexJinxes([]),
	nightSheet: { firstNight: [...NIGHT_MARKERS], otherNight: [...NIGHT_MARKERS] }
};
