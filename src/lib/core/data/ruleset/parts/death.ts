/**
 * What happens when a player dies: what everyone sees, and what the dead may still do. A game
 * that leaves it out plays as Blood on the Clocktower: nothing shown, the dead speak and vote
 * once.
 */
import { about, B, obj, oneOf } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

export const DEATH = gamePart(
	about(
		'What happens when a player dies.',
		obj({
			reveal: about(
				'What everyone sees: nothing, or their character.',
				oneOf(['none', 'character'])
			),
			speak: about('The dead may still speak.', B),
			vote: about('The dead may vote once more, or not at all.', oneOf(['once', 'none']))
		})
	),
	{ reveal: 'none', speak: true, vote: 'once' }
);
