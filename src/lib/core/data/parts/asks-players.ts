import { obj, opt, T, TOKENS } from '../field-spec.ts';
import { specPart, type PartValue, partWords } from './part.ts';

/**
 * Its player chooses players at its night step, so the Storyteller can ask them on their own
 * device in an online game (`rules/night/asked-players.ts`, plan M161):
 * - `first`, `other`: the reminders that mark the players chosen on the first night and on the
 *   others, one for each player, in the order they are chosen (the Harpy's Mad, then 2nd);
 * - `orNoOne`: the player may choose no one (the Po), or leave a once per game ability for
 *   later (the Assassin).
 *
 * A step that already asks for its players to work out an answer (`learns.choose`, the Fortune
 * Teller) needs none of this.
 */
export const asksPlayers = partWords(
	specPart(
		'night',
		'Chooses players',
		'Its player chooses players at night, marked with its reminders.',
		obj({ first: opt(TOKENS), other: opt(TOKENS), orNoOne: opt(T) }),
		(value, path, issues) => {
			if (value.first?.length || value.other?.length) return value;
			issues.add(path, 'expected the reminders for the first night or the other nights');
			return undefined;
		}
	),
	{
		first: {
			label: 'Marked on the first night',
			about: 'One reminder for each player chosen, in order.'
		},
		other: {
			label: 'Marked on other nights',
			about: 'One reminder for each player chosen, in order.'
		},
		orNoOne: { label: 'May choose no one' }
	}
);

export type AsksPlayers = PartValue<typeof asksPlayers>;
