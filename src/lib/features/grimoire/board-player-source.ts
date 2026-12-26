import type { Layer } from '#lib/core/backgrounds/layers.ts';
import type { LoadedScript } from '#lib/core/data/index.ts';
import type { GameLog } from '#lib/core/engine/index.ts';
import type { CharacterLookup, Game } from '#lib/core/model/index.ts';
import type { WatchedTable } from '#lib/core/sync/watched-table.ts';
import type {
	PublicCorner,
	PublicLook,
	PublicSeatLayout
} from '#lib/core/sync/public-projection.ts';

/**
 * What the Storyteller's player view is drawn from (BoardScriptDialog). The board builds it
 * once and hands the same one to every way in, its Script button and the grim cover's Player
 * view, so the two can never show the players' screen differently (Trevor, 2026-10-31: the
 * cover's looked different; it was given the seats without the board's shape).
 */
export interface BoardPlayerSource {
	game: Game;
	/** The game's log, for the players' History. */
	log: GameLog;
	/** The game's script, once the official data has loaded. */
	script: LoadedScript | undefined;
	logo: string | undefined;
	/** The live room's code, for Share. */
	room: string | undefined;
	characters: CharacterLookup;
	layout: PublicSeatLayout;
	corner: PublicCorner;
	look?: PublicLook;
	/** The board's own background picture or layers, or the room they come from. */
	picture?: Blob;
	layers?: readonly Layer[];
	pictureRoom?: string;
	/** Someone else's board: the table and its end as the room's phones have them. */
	watched?: WatchedTable;
}
