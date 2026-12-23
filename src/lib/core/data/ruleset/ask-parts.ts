/**
 * The parts of a secret word game of questions (`core/word-games/ask.ts`): one player, known to
 * all, knows the word and answers the table's questions on a clock, a few others know it in
 * secret, and once it is found, or isn't, someone is named. The rest of the file is what every
 * game has: its teams (`alignments`), roles (`types`) and setup sheet (`setup`).
 */
import { about, COUNT, INT, list, obj, oneOf, opt, STR, T } from '#lib/core/data/field-spec.ts';
import { TEAM_FIELDS } from './parts/alignments.ts';
import { gamePart } from './parts/part.ts';
import { SETUP_CHOICE } from './parts/setup.ts';
import { TYPE_FIELDS } from './parts/types.ts';

/** Who is looked for once the questions are over, and who names them. */
const SEARCH = {
	seek: about('The role looked for, by its id. Its side wins when they are not named.', STR),
	by: opt(
		about(
			'The role whose players show themselves and name them, by its id. Everyone points when left out.',
			STR
		)
	),
	seconds: opt(about('How long that role has to talk it over; no clock when left out.', COUNT))
};

/** Every part of a game of questions: the shared ones, in the same words, and its own. */
export const ASK_PARTS = {
	alignments: gamePart(
		about(
			'The sides of the game, as History counts them.',
			list(
				obj({
					...TEAM_FIELDS,
					winLine: about('What the table reads when it wins (“The Village wins.”).', STR),
					informed: opt(about('Its players’ cards name each other.', T))
				})
			)
		)
	),
	types: gamePart(
		about(
			'The roles players are dealt.',
			list(
				obj({
					...TYPE_FIELDS,
					alignment: about('The side its players are on.', STR),
					called: opt(
						about(
							'It in a sentence, after “Alex was” (“the Seer”, “a Werewolf”); its name when left out.',
							STR
						)
					),
					card: about(
						'Whether its players’ card shows the word beside their role, or none.',
						oneOf(['word', 'none'])
					),
					rest: opt(about('Everyone not dealt another role has this one.', T)),
					neverAnswers: opt(
						about('Its players are never the one who answers, where that player has a role too.', T)
					)
				})
			)
		)
	),
	setup: gamePart(SETUP_CHOICE),
	word: gamePart(
		about(
			'Where the word comes from.',
			obj({ list: opt(about('The word list setup starts with, by its id.', STR)) })
		)
	),
	questions: gamePart(
		about(
			'The questions the table asks to find the word.',
			obj({
				answerer: about(
					'The player who answers them, known to all: the next one round the table each round.',
					obj({
						one: about('Their name (“Master”).', STR),
						hasRole: opt(
							about(
								'They are dealt a secret role as well. Left out, they have none, and are on the side of the rest.',
								T
							)
						)
					})
				),
				seconds: about('How long the table has, for the host to change at setup.', COUNT),
				answers: opt(
					about(
						'How many of each answer they have, given on the device. Left out, they answer aloud as often as they like.',
						obj({
							yesNo: about('Yes and No together; the last one ends the questions.', COUNT),
							maybe: about('Maybe.', INT),
							soClose: about('So close.', INT)
						})
					)
				)
			})
		)
	),
	ending: gamePart(
		about(
			'What follows the questions. Everyone tied for the most votes is named.',
			obj({
				found: about(
					'When the word is found.',
					obj({
						...SEARCH,
						finder: opt(
							about(
								'Whoever found the word is voted on first, yes or no: named, or cleared. Once cleared, they decide a tie.',
								T
							)
						)
					})
				),
				missed: opt(about('When it is not found in time. Left out, everyone loses.', obj(SEARCH)))
			})
		)
	)
} as const;
