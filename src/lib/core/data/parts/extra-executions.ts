import { COUNT, obj, TOKEN } from '../field-spec.ts';
import { specPart, type PartValue, partWords } from './part.ts';

/**
 * While its reminder is on a player, the day has this many executions more than the game's
 * usual limit (`nominations.executionsPerDay`): the Trouble Maker's two in one day, in Ultimate
 * Werewolf (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook). A game with no
 * limit is unchanged. Read by `rules/day/execution-limit.ts`.
 */
export const extraExecutions = partWords(
	specPart(
		'day',
		'Extra executions',
		'While its reminder is on a player, the day has more executions than usual.',
		obj({ token: TOKEN, count: COUNT })
	),
	{
		token: { label: 'Reminder' },
		count: { label: 'How many more' }
	}
);

export type ExtraExecutions = PartValue<typeof extraExecutions>;
