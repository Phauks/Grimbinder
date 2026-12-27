import { indexJinxes } from '#lib/core/data/jinxes.ts';
import { NO_GAME_DATA, type GameData } from '#lib/core/data/game-data.ts';
import { loadScript } from '#lib/core/data/script.ts';
import { gameFileRuleset } from './games.ts';
import type { GameFile } from './types.ts';

/** The app's own game's characters, jinxes and night order as the engine reads them. */
export function gameDataOf(file: GameFile): GameData {
	const game = gameFileRuleset(file);
	const meta = { id: '_meta', name: file.name, game };
	const { script } = loadScript([meta, ...(file.characters ?? [])], NO_GAME_DATA);
	const characters = (script?.characters ?? []).map((c) => ({ ...c, comesWithApp: true as const }));
	return {
		characters,
		byId: new Map(characters.map((c) => [c.id, c])),
		jinxes: indexJinxes(
			(script?.homebrewJinxes ?? []).map(({ characters: pair, reason }) => ({
				characters: pair,
				reason
			}))
		),
		nightSheet: game.nightSheet ?? NO_GAME_DATA.nightSheet
	};
}
