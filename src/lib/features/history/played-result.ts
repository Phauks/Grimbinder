import type { PlayedGame } from '#lib/core/protocol/history/played-game.ts';

/** Known only with a winner and the side this player was on. */
export const decided = (game: PlayedGame) => !!game.winner && !!game.me.alignment;

export const won = (game: PlayedGame) => decided(game) && game.winner === game.me.alignment;
