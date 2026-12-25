/**
 * The parts of a one night game: roles are dealt, one night passes with everyone's eyes closed,
 * the table talks, and one vote ends it (`core/one-night/`). In the night the roles look at and
 * swap cards in a fixed order (`cards`, as Before Sunup does), or each player wakes at the hour
 * their die shows (`dice`, as The Pie Thief does); a game sets one of them. The rest of the file
 * is what every game has: its teams (`alignments`), roles (`types`) and setup sheet (`setup`).
 */
import {
	about,
	byKey,
	COUNT,
	list,
	NUM,
	NUMS,
	obj,
	oneOf,
	opt,
	STR,
	STRS,
	T,
	variants
} from '#lib/core/data/field-spec.ts';
import { TEAM_FIELDS } from './parts/alignments.ts';
import { gamePart } from './parts/part.ts';
import { SETUP_CHOICE } from './parts/setup.ts';
import { TYPE_FIELDS } from './parts/types.ts';

const DIES = {
	label: 'Voted out',
	has: 'dies',
	spec: obj({ dies: about('A player with this role is voted out.', STR) })
} as const;
const NONE_DIE = {
	label: 'Not voted out',
	has: 'noneDie',
	spec: obj({ noneDie: about('No player with this role is voted out.', STR) })
} as const;
const IN_PLAY = {
	label: 'In play',
	has: 'inPlay',
	spec: obj({ inPlay: about('A player has this role at the end.', STR) })
} as const;
const NOT_IN_PLAY = {
	label: 'Not in play',
	has: 'notInPlay',
	spec: obj({ notInPlay: about('No player has this role at the end.', STR) })
} as const;
const DEATHS = {
	label: 'Anyone voted out',
	has: 'deaths',
	spec: obj({
		deaths: about('Whether anyone at all is voted out: none, or some.', oneOf(['none', 'some']))
	})
} as const;
const OWN = {
	label: 'This player',
	has: 'own',
	spec: obj({
		own: about('Whether this player is voted out (dies) or not (lives).', oneOf(['dies', 'lives']))
	})
} as const;

const TEAM_WINS = variants(DIES, NONE_DIE, IN_PLAY, NOT_IN_PLAY, DEATHS);
const ROLE_WINS = variants(OWN, DIES, NONE_DIE, IN_PLAY, NOT_IN_PLAY, DEATHS);

/** What a role swaps its card with in the night. */
const SWAPS = ['player', 'centre', 'two-others'] as const;

const WAKE = obj({
	role: about('The role that wakes.', STR),
	copies: opt(
		about('It becomes a copy of another player’s card, and acts as that role at once.', T)
	),
	sees: opt(about('The roles whose players it learns, its own included or not.', STRS)),
	look: opt(
		about(
			'The cards it may look at: one player’s, or this many in the centre.',
			obj({
				player: opt(about('One other player’s card.', T)),
				centre: opt(about('This many centre cards.', COUNT))
			})
		)
	),
	alone: opt(
		about('With no one else awake as its role, it may look at this many centre cards.', COUNT)
	),
	swap: opt(
		about(
			'The swap it makes.',
			obj({
				with: about(
					'Its own card with a player’s, its own with one in the centre, or two other players’ cards.',
					oneOf(SWAPS)
				),
				optional: opt(about('It may choose not to.', T)),
				sees: opt(about('It then sees the card it took.', T))
			})
		)
	),
	ownCard: opt(about('It sees its own card as it now is.', T))
});

const CARDS = about(
	'Every player has one card, and more lie in the centre. Your role is the card you hold at the end.',
	obj({
		centre: about('How many cards lie in the centre.', COUNT),
		first: opt(about('The cards setup starts with, by role: a first game’s.', byKey(COUNT))),
		wakes: about('The roles that act in the night, in the order they wake.', list(WAKE))
	})
);

const DICE = about(
	'Every player rolls a die, and wakes at the hour it shows.',
	obj({
		sides: about('How many hours the night has: the sides of the die.', COUNT),
		two: opt(
			about('The player counts at which each rolls two dice and picks the hour to wake at.', NUMS)
		),
		taker: about('The one role that acts at every hour it rolled, seen by whoever is awake.', STR),
		takes: about('What it takes, as players read it (“the cheese”).', STR),
		peek: opt(about('Anyone else awake alone may peek at one die, with one die each.', T)),
		followers: opt(
			about(
				'The players who join the taker’s side in the night.',
				obj({
					one: about('Its name for one (“Follower”).', STR),
					many: about('Its name for more than one (“Followers”).', STR),
					at: about(
						'How many it gains, by player count; none at a count left out.',
						byKey(
							obj({
								count: about('How many join.', COUNT),
								watchers: opt(about('Only from those awake as it acted; else from anyone.', T)),
								takerHidden: opt(about('They learn each other, but not who the taker is.', T))
							})
						)
					)
				})
			)
		)
	})
);

/** Every part of a one night game: the shared ones, in the same words, its night and its vote. */
export const NIGHT_PARTS = {
	alignments: gamePart(
		about(
			'The sides of the game, and what each needs to win.',
			list(
				obj({
					...TEAM_FIELDS,
					winLine: opt(
						about('What the table reads when it wins (“The village wins.”), set with `wins`.', STR)
					),
					wins: opt(
						about(
							'Its ways to win: any one of them, when everything in it holds. Left out, each of its players wins by their own role’s.',
							list(list(TEAM_WINS))
						)
					)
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
					ability: about('What it does, as its players read it.', STR),
					image: opt(
						about(
							'Its picture: a link, or one of the app’s own, such as /data/icons/before-sunup/tracker.svg. Left out, it has the plain one.',
							STR
						)
					),
					imageColour: opt(
						about(
							'The colour its picture is shown in; left out, its own colours.',
							obj({
								colour: about(
									'“team” for its side’s colour, or one written as # and six digits.',
									STR
								),
								strength: opt(about('From 0.1 to 1: how strong. Left out, all of it.', NUM)),
								noTeam: opt(
									about(
										'“original” keeps its own colours when its side has none. Left out, it is grey.',
										oneOf(['original'])
									)
								)
							})
						)
					),
					most: opt(about('The most cards of it in one game; one when left out.', COUNT)),
					optional: opt(
						about(
							'The host may switch it on, in place of one of another role.',
							obj({
								instead: about('The role it takes the place of.', STR),
								from: about('The fewest players it needs.', COUNT)
							})
						)
					),
					takesOne: opt(about('Voted out, it takes the player it points at too.', T)),
					alsoWins: opt(
						about('Its players also win when any one of these holds.', list(list(ROLE_WINS)))
					)
				})
			)
		)
	),
	setup: gamePart(SETUP_CHOICE),
	night: gamePart(
		about('What happens in the night: cards or dice.', obj({ cards: opt(CARDS), dice: opt(DICE) }))
	),
	vote: gamePart(
		about(
			'The vote that ends the game: everyone at once, everyone tied for the most voted out.',
			obj({
				least: about('With fewer votes than this for everyone, no one is voted out.', COUNT)
			})
		)
	)
} as const;
