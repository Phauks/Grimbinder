import { list, obj, oneOf, TOKEN } from '../field-spec.ts';
import { specPart, type PartValue, partWords } from './part.ts';

/**
 * What the player carrying a reminder may not do while it is on them: `speaking` aloud,
 * `voting`, `nominating`, `nominated` (being nominated) or `dying` by day. Ultimate Werewolf's
 * Enchantress silences a player for a day, who may still vote, and its Old Hag sends one out of
 * the village for a day, who takes no part in it and can't be killed
 * (https://rulespal.com/ultimate-werewolf-ultimate-edition/rulebook).
 */
export const KEPT_FROM = ['speaking', 'voting', 'nominating', 'nominated', 'dying'] as const;
export type KeptFrom = (typeof KEPT_FROM)[number];

/**
 * The `keepsFrom` part of a character's rules block: while its `token` is on a player, they are
 * kept `from` these, whether or not the character's own player is still alive. The app warns and
 * never blocks; in an online call, only the Storyteller hears a player kept from speaking
 * (`rules/day/kept-from.ts`).
 */
export const keepsFrom = partWords(
	specPart(
		'day',
		'Keeps a player from',
		'What the player with its reminder may not do in the day.',
		obj({ token: TOKEN, from: list(oneOf(KEPT_FROM)) }),
		(value, path, issues) => {
			if (value.from.length > 0) return value;
			issues.add(`${path}.from`, 'expected at least one');
			return undefined;
		}
	),
	{
		token: { label: 'Reminder' },
		from: { label: 'Kept from' },
		'from.*': {
			names: {
				speaking: 'Speaking',
				voting: 'Voting',
				nominating: 'Nominating',
				nominated: 'Being nominated',
				dying: 'Dying by day'
			}
		}
	}
);

export type KeepsFrom = PartValue<typeof keepsFrom>;
