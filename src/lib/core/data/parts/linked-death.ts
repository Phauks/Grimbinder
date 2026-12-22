import { obj, opt, TOKEN, typeOf } from '../field-spec.ts';
import { ALIGNMENTS } from '../types.ts';
import { specPart, type PartValue, partWords } from './part.ts';

/**
 * The `linkedDeath` part of a character's rules block: the players carrying its reminder die
 * together. When one of them dies, the board offers to mark every other living player with that
 * reminder dead too (Cupid's Lovers in Ultimate Werewolf: "If one of the lovers dies, the other
 * dies too", https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook).
 * `ownTeam`: an alignment of the game. When the players with the reminder are on different
 * teams, they leave them for this one, which wins once they are the only players alive (the
 * Lovers, same page).
 */
export const linkedDeath = partWords(
	specPart(
		'deaths',
		'Linked death',
		'The players with its reminder die together.',
		obj({ token: TOKEN, ownTeam: opt(typeOf(ALIGNMENTS)) })
	),
	{
		token: {
			label: 'Reminder'
		},
		ownTeam: {
			label: 'Their own team, when on different teams',
			about: 'An alignment’s id. It wins once they are the only players alive.'
		}
	}
);

export type LinkedDeath = PartValue<typeof linkedDeath>;
