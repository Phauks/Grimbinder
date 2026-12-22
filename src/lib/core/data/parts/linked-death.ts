import { obj, oneOf, opt, TOKEN, typeOf } from '../field-spec.ts';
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
 * `takes`: `self`, only this character's own player dies, when a player with the reminder does,
 * and never the other way round (the Dire Wolf's companion,
 * https://board-games.fandom.com/wiki/Ultimate_Werewolf/Roles). Left out, all of them do.
 */
export const linkedDeath = partWords(
	specPart(
		'deaths',
		'Linked death',
		'The players with its reminder die together.',
		obj({
			token: TOKEN,
			ownTeam: opt(typeOf(ALIGNMENTS)),
			takes: opt(oneOf(['self']))
		}),
		(value, path, issues) => {
			if (!value.takes || !value.ownTeam) return value;
			issues.add(`${path}.takes`, 'not with "ownTeam"');
			return undefined;
		}
	),
	{
		token: {
			label: 'Reminder'
		},
		ownTeam: {
			label: 'Their own team, when on different teams',
			about: 'An alignment’s id. It wins once they are the only players alive.'
		},
		takes: {
			label: 'Who dies with them',
			about: 'Every player with its reminder when left out.',
			names: { self: 'Only its own player' }
		}
	}
);

export type LinkedDeath = PartValue<typeof linkedDeath>;
