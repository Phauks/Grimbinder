import { anyOf, obj, TOKEN } from '../field-spec.ts';
import { specPart, type PartValue, partWords } from './part.ts';

/**
 * What a reminder whose effect the Storyteller picks can do, each one the rules know (the Angel's
 * Something Bad, https://wiki.bloodontheclocktower.com/Angel: its How to Run and Examples list
 * these punishments):
 * - `no-kill`: its player kills no one on one night (no attack the next night);
 * - `poisoned`: its player is poisoned while it is marked;
 * - `mad`: its player is mad while it is marked (a day reminder line);
 * - `no-vote-today`: its player may not vote for a day (a day reminder line);
 * - `no-ability-today`: its player has no ability for a day;
 * - `dies`: its player dies (the Storyteller marks them dead);
 * - `other`: something the Storyteller makes up, in their own words in the reminder's note. The
 *   app acts on none of it. Every picked-effect reminder offers it, listed or not (Trevor,
 *   2026-11-02: "Allow for something not hard coded").
 */
export const REMINDER_EFFECTS = [
	'no-kill',
	'poisoned',
	'mad',
	'no-vote-today',
	'no-ability-today',
	'dies',
	'other'
] as const;
export type ReminderEffectKind = (typeof REMINDER_EFFECTS)[number];

/**
 * A reminder that carries an effect the Storyteller picks (Trevor, 2026-11-02: M17f): its
 * reminder `token`, whose effect the Storyteller picks from `effects` or writes.
 */
export const pickedEffect = partWords(
	specPart(
		'abilities',
		'Picked effect',
		'Its reminder carries an effect the Storyteller picks, or their own words.',
		obj({ token: TOKEN, effects: anyOf(REMINDER_EFFECTS) })
	),
	{
		token: {
			label: 'Reminder'
		},
		effects: {
			label: 'Effects offered',
			names: {
				'no-kill': 'Kills no one for a night',
				poisoned: 'Poisoned',
				mad: 'Must bluff',
				'no-vote-today': 'May not vote today',
				'no-ability-today': 'No ability today',
				dies: 'Dies',
				other: 'The Storyteller’s own words'
			}
		}
	}
);

export type PickedEffect = PartValue<typeof pickedEffect>;
