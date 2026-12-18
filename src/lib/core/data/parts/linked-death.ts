import { obj, TOKEN } from '../field-spec.ts';
import { specPart, type PartValue, partWords } from './part.ts';

/**
 * The `linkedDeath` part of a character's rules block: the players carrying its reminder die
 * together. When one of them dies, the board offers to mark every other living player with that
 * reminder dead too (Cupid's Lovers in Ultimate Werewolf: "If one of the lovers dies, the other
 * dies too", https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook).
 */
export const linkedDeath = partWords(
	specPart(
		'deaths',
		'Linked death',
		'The players with its reminder die together.',
		obj({ token: TOKEN })
	),
	{
		token: {
			label: 'Reminder'
		}
	}
);

export type LinkedDeath = PartValue<typeof linkedDeath>;
