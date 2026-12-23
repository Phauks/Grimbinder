/**
 * The parts of a game of made-up answers (`core/word-games/bluff.ts`): everyone but the player
 * guessing answers a question, one of them truly, and the guesser picks out the made-up answers.
 * Everyone plays for themselves, so the file has no teams: only its roles (`types`) and how many
 * can play (`setup`) are what every game has.
 */
import { about, COUNT, INT, list, obj, opt, STR, T } from '#lib/core/data/field-spec.ts';
import { gamePart } from './parts/part.ts';
import { SETUP_CHOICE } from './parts/setup.ts';
import { TYPE_FIELDS } from './parts/types.ts';

const { id, one, many } = TYPE_FIELDS;

/** Every part of a game of made-up answers: the shared ones, in the same words, and its own. */
export const BLUFF_PARTS = {
	types: gamePart(
		about(
			'The two roles: the one player who gives the true answer, and everyone else who makes one up.',
			list(
				obj({
					id,
					one,
					many,
					called: opt(
						about(
							'It in a sentence, after “You are” (“the Real Gold”); its name when left out.',
							STR
						)
					),
					rest: opt(about('Everyone who makes an answer up has this one.', T))
				})
			)
		)
	),
	setup: gamePart(SETUP_CHOICE),
	answers: gamePart(
		about(
			'The question each turn asks, and who picks out the made-up answers.',
			obj({
				kind: opt(
					about('The kind of question setup starts with, by its id; every kind when left out.', STR)
				),
				guesser: about(
					'The player who picks them out, the next one round the table each turn.',
					obj({ one: about('Their name (“Guesser”).', STR) })
				)
			})
		)
	),
	turns: gamePart(
		about(
			'How many times each player guesses, for the host to choose. The game is over once all have.',
			obj({
				most: about('The most.', COUNT),
				first: about('How many setup starts with.', COUNT),
				small: opt(
					about(
						'How many it starts with at a small table instead.',
						obj({
							upTo: about('The most players at one.', COUNT),
							first: about('How many setup starts with there.', COUNT)
						})
					)
				)
			})
		)
	),
	points: gamePart(
		about(
			'The points a turn is worth. Picking out the true answer ends it, and the guesser scores nothing.',
			obj({
				caught: about('To the guesser, for each made-up answer picked out.', INT),
				all: about('To them as well, for picking out every one.', INT),
				away: about(
					'To each player whose made-up answer was not picked out, for each answer that was.',
					INT
				),
				honest: about(
					'To the player with the true answer, when it is picked out, for each answer that was not.',
					INT
				)
			})
		)
	)
} as const;
