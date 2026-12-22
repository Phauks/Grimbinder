/**
 * Who can run a game: a person, the app, or either, as each game chooses (Trevor, 2026-12-22:
 * "Clocktower could not be run by an automatic storyteller, needs to be a choice per game"). A
 * game that leaves it out needs a person, who can run anything by hand. With the app running it,
 * nobody hosts: it reads each night step aloud (Host: The app, Trevor 2026-12-17).
 */
import { about, obj, oneOf } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

/** `person`: someone runs every game. `app`: the app always does. `either`: the table chooses. */
export const HOST_CHOICES = ['person', 'either', 'app'] as const;
export type HostBy = (typeof HOST_CHOICES)[number];

export const HOST = gamePart(
	about(
		'Who can run the game.',
		obj({
			by: about(
				'`person`: someone hosts every game. `app`: the app runs every game, with nobody hosting. `either`: the table chooses.',
				oneOf(HOST_CHOICES)
			)
		})
	),
	{ by: 'person' }
);
