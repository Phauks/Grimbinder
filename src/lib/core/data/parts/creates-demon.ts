import { booleanPart } from './part.ts';

/**
 * Its night ability can turn a player into a new Demon (the Pit-Hag,
 * https://wiki.bloodontheclocktower.com/Pit-Hag), so the Demon may change hands.
 */
export const createsDemon = booleanPart(
	'night',
	'Creates {demon_a}',
	'Its night ability can turn a player into a new {demon_one}.'
);
