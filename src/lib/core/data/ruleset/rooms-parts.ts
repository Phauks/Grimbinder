/**
 * The parts of a game of two rooms (`core/two-rooms/`): the players are split between two rooms
 * with a card each, every round the rooms' leaders send players to the other one, and where two
 * of them end decides which side wins. The rest of the file is what every game has: its teams
 * (`alignments`), cards (`types`) and how many can play (`setup`).
 */
import {
	about,
	COUNT,
	list,
	NUMS,
	obj,
	oneOf,
	opt,
	STR,
	T,
	variants
} from '#lib/core/data/field-spec.ts';
import { TEAM_FIELDS } from './parts/alignments.ts';
import { gamePart } from './parts/part.ts';
import { SETUP_CHOICE } from './parts/setup.ts';
import { TYPE_FIELDS } from './parts/types.ts';

/** How a card on neither side wins. */
const OWN_WIN = variants(
	{
		label: 'Predicts',
		has: 'predicts',
		spec: obj({
			predicts: about('Says which side wins before the cards are shown, and is right.', T)
		})
	},
	{
		label: 'With',
		has: 'with',
		spec: obj({ with: about('Ends in the room of the player with this card.', STR) })
	},
	{
		label: 'Away',
		has: 'away',
		spec: obj({ away: about('Ends in the other room from the player with this card.', STR) })
	}
);

/** Every part of a game of two rooms: the shared ones, in the same words, and its own. */
export const ROOMS_PARTS = {
	alignments: gamePart(
		about(
			'The two sides, and any other: players on neither, who each win by their own card.',
			list(
				obj({
					...TEAM_FIELDS,
					winLine: opt(
						about(
							'What the table reads when it wins (“Blue team wins”), for each of the two sides.',
							STR
						)
					)
				})
			)
		)
	),
	types: gamePart(
		about(
			'The cards players are dealt.',
			list(
				obj({
					...TYPE_FIELDS,
					alignment: about('The side its players are on.', STR),
					ability: about('What it needs to win, as its player reads it.', STR),
					dealt: opt(
						about(
							'When it is dealt. `rest`: one on each side, for everyone with no other card, as many of each. `odd`: one, when those don’t come out even. Left out, the two who decide the game are always dealt, and any other when the host adds it.',
							oneOf(['rest', 'odd'])
						)
					),
					wins: opt(about('How it wins, for a card on neither side.', OWN_WIN))
				})
			)
		)
	),
	setup: gamePart(SETUP_CHOICE),
	rooms: gamePart(
		about(
			'The two rooms: who decides the game, and the rounds of sending players over.',
			obj({
				meet: about(
					'The two cards that decide the game, one on each side.',
					obj({
						seek: about('Its side wins when both end in the same room.', STR),
						hide: about('Its side wins when they end apart.', STR)
					})
				),
				plans: about(
					'The rounds a game may have, each with its own number of them, for the host to choose. Setup starts with the first.',
					list(
						obj({
							from: opt(about('The fewest players it needs; any number when left out.', COUNT)),
							seconds: about(
								'How long each round lasts, for the host to change at setup: one number a round.',
								NUMS
							),
							hostages: about(
								'How many players each room sends each round, by how many play: a row holds up to the next one.',
								list(
									obj({
										from: about('The fewest players it is for.', COUNT),
										each: about('How many each room sends: one number a round.', NUMS)
									})
								)
							)
						})
					)
				),
				colourFrom: opt(
					about(
						'The fewest players at which one may show another only their colour; never when left out.',
						COUNT
					)
				)
			})
		)
	)
} as const;
