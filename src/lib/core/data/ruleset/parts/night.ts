/**
 * Who runs the night. `host`: the host decides what happens at night and what each player
 * learns. A game that leaves it out has a host-run night. `narrated`: the app can run a game of
 * it with nobody hosting (Host: The app, Trevor 2026-12-17), reading each night step aloud.
 */
import { about, B, obj, oneOf, opt, variants } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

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
					narrated: opt(
						about(
							'The app can run it with nobody hosting: it reads each night step aloud and times it.',
							B
						)
					)
				})
			)
		})
	),
	{ kind: 'host' }
);
