import { booleanPart } from './part.ts';

/**
 * Its night step belongs to every player of its character type, whichever character of that
 * type they hold, and is one step however many there are (`rules/night/type-step.ts`). The
 * step is there while one of them lives, even when nobody holds this character: Ultimate
 * Werewolf's Werewolf, whose kill the Wolf Cub and the Lone Wolf choose too
 * (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook). A player of the type
 * whose own condition for waking doesn't hold yet (`wakesWhen`) is left out.
 */
export const typeNightStep = booleanPart(
	'night',
	'Its whole type’s night step',
	'Every player of its type shares this one night step, even when nobody holds the character.'
);
