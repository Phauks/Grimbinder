/**
 * The parts of a secret word game (`core/word-games/`): most of the table shares a word, the
 * others hold a near one or none, everyone gives clues in turn, and the table votes for who
 * doesn't know it. The rest of the file is what every game has: its teams (`alignments`), roles
 * (`types`) and setup sheet (`setup`).
 */
import { about, COUNT, INT, list, obj, oneOf, opt, STR, T } from '#lib/core/data/field-spec.ts';
import { TEAM_FIELDS } from './parts/alignments.ts';
import { gamePart } from './parts/part.ts';
import { SETUP_CHOICE } from './parts/setup.ts';
import { TYPE_FIELDS } from './parts/types.ts';

/** Every part of a secret word game: the shared ones, in the same words, its word and its vote. */
export const WORD_PARTS = {
	alignments: gamePart(
		about(
			'The sides of the game, as History counts them.',
			list(
				obj({
					...TEAM_FIELDS,
					winLine: opt(about('What the table reads when it wins (“The Operators win.”).', STR))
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
							'It in a sentence, after “Alex was” (“the Imposter”, “an Operator”); its name when left out.',
							STR
						)
					),
					card: about(
						'What its players’ card holds: the word, a near one from the same list, or none. Only a card with none says its role.',
						oneOf(['word', 'near', 'none'])
					),
					rest: opt(about('Everyone not dealt another role has this one.', T)),
					count: opt(
						about(
							'How many of it the host may deal; always one when left out.',
							obj({
								least: about('The fewest: 0 when the host may leave it out.', INT),
								most: about('The most.', COUNT),
								first: about('How many setup starts with.', INT)
							})
						)
					),
					line: opt(about('What the host reads beside its switch.', STR)),
					guess: opt(about('Voted for, it has one guess at the word, and wins by it.', T)),
					notFirst: opt(about('It never gives the first clue.', T))
				})
			)
		)
	),
	setup: gamePart(SETUP_CHOICE),
	word: gamePart(
		about(
			'Where the word comes from, and what is shown of it.',
			obj({
				list: opt(about('The word list setup starts with, by its id.', STR)),
				grid: opt(
					about('The host may show everyone this many words, the secret one among them.', COUNT)
				),
				master: opt(
					about(
						'The host may have a player write each round’s word, in turn, instead of a list. They take no other part, and score with those who hold no word.',
						obj({ one: about('Their name (“Question Master”).', STR) })
					)
				)
			})
		)
	),
	clues: gamePart(
		about(
			'The clues players give in turn, round the table.',
			obj({
				by: about(
					'How a clue is given: one word aloud, or one line on a drawing everyone shares.',
					oneOf(['say', 'draw'])
				),
				rounds: opt(
					about(
						'How many times round the table before a vote, for the host to choose; once when left out.',
						obj({
							most: about('The most.', COUNT),
							first: about('How many setup starts with.', COUNT)
						})
					)
				)
			})
		)
	),
	vote: gamePart(
		about(
			'The vote after the clues.',
			obj({
				until: about(
					'One vote ends the round, or each puts a player out until a side has won: the role most hold once it is alone, the others once one player with it is left.',
					oneOf(['once', 'won'])
				),
				points: opt(
					about(
						'What a round scores each player on the side that won it, with one vote.',
						obj({
							escaped: about('For a player with no word whom the vote missed.', COUNT),
							guessed: about('For one it caught, who then guessed the word.', COUNT),
							caught: about('For each of the others, when it caught them.', COUNT),
							goal: opt(about('The game is won with this many points; never when left out.', COUNT))
						})
					)
				)
			})
		)
	)
} as const;
