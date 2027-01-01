import { idOf, obj, oneOf, opt, T, TOKEN } from '../field-spec.ts';
import { READY_CHOICES } from '../../secret-choice/ready.ts';
import type { ReminderLabel } from '../types.ts';
import { specPart, partWords } from './part.ts';

/**
 * What a protection stops: the Demon's kill, any death, only an execution (the Devil's
 * Advocate's, https://wiki.bloodontheclocktower.com/Devil%27s_Advocate), any death but an
 * execution (the Storm Catcher's good character "can only die by execution",
 * https://wiki.bloodontheclocktower.com/Storm_Catcher), or any death by day, an execution
 * included (the Vizier "cannot die during the day",
 * https://wiki.bloodontheclocktower.com/Vizier), or only an exile (the Deviant "cannot be
 * exiled" if funny, https://wiki.bloodontheclocktower.com/Deviant).
 */
export const PROTECTS_FROM = [
	'demon',
	'any',
	'execution',
	'not-execution',
	'day',
	'exile'
] as const;
/**
 * `night`: it lasts only the night it is given ("can't die tonight"), so never stops an
 * execution. `storytellerDecides`: the player only "might not die" (the Pacifist, the
 * Psychopath's roshambo), so the grimoire never applies it; the Storyteller picks it in the
 * Execution sheet's Saved by. `whileNeighboursGood`: it holds only while both of the
 * character's alive neighbours are good (the Tea Lady,
 * https://wiki.bloodontheclocktower.com/Tea_Lady). `whileCarrierAlive`: it holds only while a
 * player carrying this character's token lives (the Lleech cannot die while its host, marked
 * with its Poisoned, is alive: https://wiki.bloodontheclocktower.com/Lleech, M15h).
 * `choice`: the player plays this secret choice against whoever nominated them, and is saved
 * unless they lose; the id of one the game has (`secretChoices`) or of a ready one.
 */
export type Protects = (
	| { who: 'self' | 'good'; from: (typeof PROTECTS_FROM)[number] }
	| { who: 'marked'; token: ReminderLabel; from: (typeof PROTECTS_FROM)[number] }
) & {
	night?: true;
	storytellerDecides?: true;
	whileNeighboursGood?: true;
	whileCarrierAlive?: ReminderLabel;
	choice?: string;
};

/**
 * The ability stops a death: its own player's (`self`, the Soldier), the player marked
 * with its `token` (the Monk's "Safe") or any good player's (`good`, the Pacifist), against
 * the Demon's kill only, any kill, or an execution only.
 */
export const protects = partWords(
	specPart(
		'deaths',
		'Protects',
		'The ability stops a death: its own player’s, a marked player’s or any good player’s.',
		obj({
			who: oneOf(['self', 'marked', 'good']),
			token: opt(TOKEN),
			from: oneOf(PROTECTS_FROM),
			night: opt(T),
			storytellerDecides: opt(T),
			whileNeighboursGood: opt(T),
			whileCarrierAlive: opt(TOKEN),
			choice: opt(idOf(READY_CHOICES.map((c) => c.id)))
		}),
		(value, path, issues): Protects | undefined => {
			const { who, token, ...rest } = value;
			if (who === 'marked') {
				if (token) return { who, token, ...rest };
				issues.add(`${path}.token`, 'missing');
				return undefined;
			}
			if (token === undefined) return { who, ...rest };
			issues.add(`${path}.token`, 'only a marked player has a token');
			return undefined;
		}
	),
	{
		who: {
			label: 'Who',
			names: {
				self: 'Its own player',
				marked: 'The player with its reminder',
				good: 'Any good player'
			}
		},
		token: {
			label: 'Reminder'
		},
		from: {
			label: 'Against',
			names: {
				demon: 'The {demon_one}’s kill',
				any: 'Any death',
				execution: 'Only an execution',
				'not-execution': 'Any death but an execution',
				day: 'Any death by day',
				exile: 'Only an exile'
			}
		},
		night: {
			label: 'Only tonight'
		},
		storytellerDecides: {
			label: 'Storyteller decides',
			about: 'The player only might not die.'
		},
		whileNeighboursGood: {
			label: 'While both neighbours are good'
		},
		whileCarrierAlive: {
			label: 'While the player with it lives'
		},
		choice: {
			label: 'Secret choice',
			about: 'Saved unless they lose it to their nominator.'
		}
	}
);
