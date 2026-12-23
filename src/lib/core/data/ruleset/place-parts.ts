/**
 * The parts of a secret word game of places (`core/word-games/place.ts`): everyone but one
 * player knows where they all are, and questions on a clock are to find that player out before
 * they work out the place. The rest of the file is what every game has: its teams
 * (`alignments`), roles (`types`) and how many can play (`setup`).
 */
import { about, COUNT, INT, list, obj, opt, STR, T } from '#lib/core/data/field-spec.ts';
import { TEAM_FIELDS } from './parts/alignments.ts';
import { gamePart } from './parts/part.ts';
import { SETUP_CHOICE } from './parts/setup.ts';
import { TYPE_FIELDS } from './parts/types.ts';

/** Every part of a game of places: the shared ones, in the same words, and its own. */
export const PLACE_PARTS = {
	alignments: gamePart(
		about('The sides of the game, as History counts them.', list(obj(TEAM_FIELDS)))
	),
	types: gamePart(
		about(
			'The two roles: the one player who doesn’t know the place, and everyone else.',
			list(
				obj({
					...TYPE_FIELDS,
					alignment: about('The side its players are on.', STR),
					called: opt(
						about('It in a sentence, after “Alex was” (“the Spy”); its name when left out.', STR)
					),
					rest: opt(about('Everyone who knows the place has this one.', T))
				})
			)
		)
	),
	setup: gamePart(SETUP_CHOICE),
	places: gamePart(
		about(
			'The places a round may be at. Everyone sees the whole list.',
			list(
				obj({
					name: about('The place (“Lighthouse”).', STR),
					roles: opt(
						about(
							'Who may be there, one for each player who knows the place, each used once before any is used again. Left out, cards show the place alone.',
							list(STR)
						)
					)
				})
			)
		)
	),
	questions: gamePart(
		about(
			'The questions the table asks. Whoever answers asks the next one.',
			obj({
				seconds: about('How long the table has, for the host to change at setup.', COUNT),
				straightBack: opt(
					about('Whoever answered may ask the player who asked them; not when left out.', T)
				)
			})
		)
	),
	accusations: gamePart(
		about(
			'Naming the one who doesn’t know the place. It takes most of the table but the accused, and then the round is over.',
			obj({
				each: about(
					'How many times a round each player may stop the clock to accuse someone.',
					COUNT
				),
				last: opt(
					about(
						'Once time is up, each player in turn may accuse someone. Left out, the round is over.',
						T
					)
				)
			})
		)
	),
	points: gamePart(
		about(
			'The points a round is worth.',
			obj({
				caught: about('To each player who knew the place, when the other is caught.', INT),
				accuser: about('To the one who accused them, instead.', INT),
				escaped: about('To the one who didn’t know the place, when time runs out.', INT),
				named: about('To them, for naming the place.', INT),
				framed: about('To them, when someone else is accused.', INT)
			})
		)
	)
} as const;
