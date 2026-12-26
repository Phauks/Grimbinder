import { FIRST_GAME } from '#lib/core/data/games/first-game.ts';
import { isBundledGame } from '#lib/core/data/ruleset/index.ts';
import { movedTo } from '#lib/core/data/ruleset/moved-games.ts';
import { gameOptions, ownGameIdOf } from '#lib/features/modes/game-choice.ts';
import { knownGameName } from '#lib/features/modes/game-names.ts';

/** Whether every device can say what the game with this id is called. */
const knownEverywhere = (id: string): boolean =>
	id === FIRST_GAME.id || isBundledGame(id) || movedTo(id) !== undefined;

/**
 * The games of this device that other people can be asked to play, by id: one made here is
 * nothing their devices could name.
 */
export const offeredGames = (): { value: string; label: string }[] =>
	gameOptions()
		.map(({ value, label }) => ({ value: ownGameIdOf(value) ?? value, label }))
		.filter(({ value }) => knownEverywhere(value));

/** The games by name; an id this build doesn't know is shown as itself. */
export const gameNames = (ids: readonly string[]): string =>
	ids.map((id) => knownGameName(id) ?? id).join(', ');
