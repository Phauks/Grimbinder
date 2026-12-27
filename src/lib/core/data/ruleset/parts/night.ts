/**
 * Who runs the night. `host`: the host decides what happens at night and what each player
 * learns. A game that leaves it out has a host-run night. Whether the
 * app can run it with nobody hosting is `host.ts`. `bluffs`: how many characters not in play the
 * host shows the Demon, to pretend to be; a game that leaves it out has none (Trevor, 2026-12-18:
 * "Not all games give demon bluffs"; 2026-12-23: "allow 0/1/2/3").
 */
import { about, obj, oneOf, opt, upTo, variants } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

/** The most bluffs a game, or a mode of it, may give. */
export const MAX_BLUFFS = 3;

export const NIGHT = gamePart(
	about(
		'Who runs the night.',
		variants({
			label: 'Host',
			tag: 'host',
			spec: about(
				'The host decides what happens and what each player learns.',
				obj({
					kind: oneOf(['host']),
					bluffs: opt(
						about(
							'How many characters not in play the host shows the killers’ side, to pretend to be (bluffs). None when left out.',
							upTo(MAX_BLUFFS)
						)
					)
				})
			)
		})
	),
	{ kind: 'host' }
);
