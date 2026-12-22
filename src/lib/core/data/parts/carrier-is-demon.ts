import { tokenPart } from './part.ts';

/**
 * Its reminder makes whoever carries it the Demon while they do (Lil' Monsta's Is The
 * Demon on the babysitter, https://wiki.bloodontheclocktower.com/Lil%27_Monsta).
 */
export const carrierIsDemon = tokenPart(
	'abilities',
	'Carrier is the {demon_one}',
	'Its reminder makes whoever carries it the {demon_one} while they do.'
);
