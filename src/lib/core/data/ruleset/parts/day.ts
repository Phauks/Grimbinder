/**
 * The day vote (Trevor, 2026-12-17: "In clocktower, votes are counted in sequence. In other
 * games, it may be at a single instance of time"). `none`: the app counts no day vote, and the
 * host runs any elimination by hand. A game that leaves it out has none (Trevor, 2026-12-18: a
 * part left out does nothing).
 */
import { about, obj, oneOf, variants } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

const VOTES = about(
	'`sequence`: round the circle one player at a time. `together`: every hand at once.',
	oneOf(['sequence', 'together'])
);

export const DAY = gamePart(
	about(
		'How the day’s elimination is voted on.',
		variants(
			{
				label: 'Block',
				tag: 'block',
				spec: about(
					'Nominations: half the living puts a nominee on the block, and a later one needs more votes.',
					obj({ kind: oneOf(['block']), votes: VOTES })
				)
			},
			{
				label: 'Majority',
				tag: 'majority',
				spec: about(
					'More than half the living must vote to eliminate.',
					obj({ kind: oneOf(['majority']), votes: VOTES })
				)
			},
			{
				label: 'None',
				tag: 'none',
				spec: about(
					'No day vote the app counts: the host runs any elimination by hand.',
					obj({ kind: oneOf(['none']) })
				)
			}
		)
	),
	{ kind: 'none' }
);
