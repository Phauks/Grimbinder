import type { GameFile } from '#lib/core/modes/types.ts';
import { gameKey } from '#lib/features/library/library-items.ts';
import { published } from '#lib/features/workshop/workshop-downloads.svelte.ts';
import { downloadedAs } from '#lib/features/workshop/workshop-library.svelte.ts';

/** Where a game can go (plan M258): three ways to print it, or a Tabletop Simulator table. */
export const EXPORT_TO = ['crafter', 'makers', 'home', 'table'] as const;
export type ExportTo = (typeof EXPORT_TO)[number];

/**
 * Why a game can't be printed: printers refuse other people's art without their permission
 * (https://help.thegamecrafter.com/article/9-intellectual-property), so a game downloaded from
 * the Workshop is its maker's to print, and one made from a Tabletop Simulator table is nobody's
 * here while it holds that table's pictures.
 */
export function notPrintable(game: GameFile): 'imported' | 'notMaker' | undefined {
	if (game.imported && game.characters?.some(({ image }) => image)) return 'imported';
	const item = downloadedAs('game', game.id);
	return item && published.get(gameKey(game.id)) !== item.id ? 'notMaker' : undefined;
}
