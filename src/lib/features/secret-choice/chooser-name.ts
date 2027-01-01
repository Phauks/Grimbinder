import type { PlayerName } from '#lib/core/data/index.ts';
import type { Game } from '#lib/core/model/index.ts';
import { STORYTELLER_CHOOSES, type Chooser } from '#lib/core/secret-choice/types.ts';
import { seatName } from '#lib/features/game/seat-label.ts';
import { t } from '#lib/i18n/locale.svelte.ts';

/** The Storyteller, as one of those who choose. */
export const storytellerName = (): PlayerName => t('day.storyteller') as PlayerName;

export const chooserName = (game: Game, chooser: Chooser): PlayerName =>
	chooser === STORYTELLER_CHOOSES ? storytellerName() : seatName(game, chooser);

/** Every player, to choose one of. */
export const seatChoices = (game: Game) =>
	game.seating.map((seatId) => ({ seatId, name: seatName(game, seatId) }));
