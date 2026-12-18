/**
 * How the game moves through its rounds, and what each is called (Trevor, 2026-12-18: "Allow
 * setting specific names to a first night (Night 0, Prologue, etc.) or other nights"). Every game
 * plays nights and days for now; a game without them is a new variant here. A game that leaves it
 * out plays as Blood on the Clocktower: Night 1, Day 1, Night 2, and its night order headed First
 * night and Other nights.
 */
import { about, INT, obj, oneOf, opt, STR, variants } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

export const ROUNDS = gamePart(
	about(
		'How the game moves through its rounds, and what each is called.',
		variants({
			label: 'Nights and days',
			tag: 'night-day',
			spec: about(
				'A night, then a day, then the next night.',
				obj({
					kind: oneOf(['night-day']),
					night: about('A night’s name; {number} is its number (Night {number}).', STR),
					day: about('A day’s name; {number} is its number (Day {number}).', STR),
					firstNightNumber: opt(
						about(
							'The first night’s number: 1, or 0 for a Night 0 before the first day. Days count from 1.',
							INT
						)
					),
					firstNight: opt(
						about('The first night’s own name in place of its number (Prologue).', STR)
					),
					nightOrder: about(
						'The night order’s headings: the first night’s and every later night’s.',
						obj({ first: STR, other: STR })
					)
				})
			)
		})
	),
	{
		kind: 'night-day',
		night: 'Night {number}',
		day: 'Day {number}',
		nightOrder: { first: 'First night', other: 'Other nights' }
	}
);
