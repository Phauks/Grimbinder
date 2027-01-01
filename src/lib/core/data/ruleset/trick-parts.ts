/**
 * The parts of a trick-taking card game (`core/trick-games`, plan M244; Trevor, 2027-01-01: "have
 * the functionality for trick taking games"): the deck, what is passed, how a trick is played and
 * won, what the cards won are worth, and how the game ends. A game may turn over a round card each
 * round that changes any of it (`twists`), and give each player a power (`powers`). Everyone plays
 * for themselves, so the file has no teams and no roles.
 */
import {
	about,
	byKey,
	COUNT,
	INT,
	list,
	NUMS,
	obj,
	oneOf,
	opt,
	optObj,
	STR,
	STRS,
	T,
	variants,
	type SpecValue
} from '#lib/core/data/field-spec.ts';
import { gamePart } from './parts/part.ts';
import { SETUP_CHOICE } from './parts/setup.ts';

/** What a card may be printed in, each dark enough to read on it (`piece-colours.ts`). */
export const SUIT_COLOURS = ['black', 'red', 'green', 'blue', 'gold', 'purple'] as const;

const CARDS = about('Cards by id: the suit and the rank, as in “hearts-12”.', STRS);

const TO = oneOf(['left', 'right', 'across']);
/** Cards sent to another player. */
const SEND = obj({
	count: about('How many cards.', COUNT),
	to: about('Who gets them.', TO)
});
/** What a round passes; an empty list passes nothing. */
const SENDS = about('The cards each player passes, all at once.', list(SEND));

/** How a trick is played and won. Each may be changed by a round card. */
const PLAY = {
	trump: about('The suit that beats every other.', STR),
	wild: about('A suit that may always be played, and counts as the suit led.', STR),
	wins: about(
		'Which card of the suit led takes the trick. “off-suit” is the highest card that did not follow, when there is one.',
		oneOf(['highest', 'lowest', 'second', 'furthest', 'off-suit'])
	),
	follows: about('Each new suit played becomes the one to follow.', T),
	twice: about('Each player plays two cards to a trick, one each time round, and they add up.', T),
	hidden: about('Everyone but the leader plays face down until the trick is full.', T),
	ends: about('Only the highest or lowest card held of a suit may be played.', T),
	parity: about('Follow odd with odd and even with even, where able.', T),
	flips: about('Each card of this rank turns the order of the ranks over.', COUNT),
	closed: about(
		'Suits nobody may lead until one of their cards has been played by someone who could not follow, unless they hold nothing else.',
		STRS
	),
	keep: about('How many cards are left in hand at the end, and count as won.', COUNT),
	pass: about('The cards each player passes after every trick.', list(SEND)),
	aside: about(
		'Before the first trick each player sets cards aside face down, to play once their hand runs out.',
		obj({
			count: opt(about('How many. Left out, half the hand.', COUNT)),
			to: opt(about('Who plays them, if not the player who set them aside.', TO))
		})
	),
	show: about('Before the first trick each player chooses a suit and shows their cards of it.', T),
	pot: about(
		'How many cards everyone puts face down in a pot before each trick, for whoever takes it.',
		COUNT
	),
	trade: about(
		'Whoever takes a trick may swap a card of theirs for one another player played to it.',
		T
	)
};

/** What the cards won are worth. Each may be changed by a round card. */
const POINTS = {
	suits: about('The points for each card of a suit, by the suit’s id.', byKey(INT)),
	cards: about('The points for one card, by its id, in place of its suit’s.', byKey(INT)),
	trick: about('The points for each trick.', INT),
	none: about('The points for winning no trick all round.', INT),
	double: about('Suits worth twice as much, except to whoever has the most points so far.', STRS),
	pairs: about(
		'Cards of two suits score together when one player wins both, in place of their own points.',
		obj({
			suit: about('The first suit, by its id.', STR),
			with: about('The suit it pairs with.', STR),
			same: about('For two of the same rank, which pair first.', INT),
			other: about('For any other two.', INT)
		})
	)
};

const POWER = variants(
	{
		label: 'Turn the order over',
		tag: 'reverse',
		spec: about('Before a trick: its lowest card wins.', obj({ kind: oneOf(['reverse']) }))
	},
	{
		label: 'Name the suit',
		tag: 'name-suit',
		spec: about('Before a trick: names the suit led.', obj({ kind: oneOf(['name-suit']) }))
	},
	{
		label: 'Name the leader',
		tag: 'name-leader',
		spec: about('Before a trick: names who leads.', obj({ kind: oneOf(['name-leader']) }))
	},
	{
		label: 'Play above',
		tag: 'above',
		spec: about(
			'Before a trick: everyone else plays above a rank, where able.',
			obj({ kind: oneOf(['above']), rank: about('The rank to play above.', COUNT) })
		)
	},
	{
		label: 'Count as zero',
		tag: 'zero',
		spec: about(
			'On their turn: a low card counts as 0.',
			obj({ kind: oneOf(['zero']), most: about('The highest rank it works on.', COUNT) })
		)
	},
	{
		label: 'Any card',
		tag: 'any-card',
		spec: about(
			'On their turn, when not leading: any card worth no points, whatever suit was led.',
			obj({ kind: oneOf(['any-card']) })
		)
	},
	{
		label: 'Swap their card',
		tag: 'swap',
		spec: about(
			'Once a trick is full: takes back their card for another of its suit.',
			obj({ kind: oneOf(['swap']), not: opt(CARDS) })
		)
	},
	{
		label: 'Deal the trick back',
		tag: 'redeal',
		spec: about(
			'On winning a trick: shuffles it, deals it back into the hands and leads again.',
			obj({ kind: oneOf(['redeal']), not: opt(CARDS) })
		)
	},
	{
		label: 'Choose the suit for them',
		tag: 'lead-suit',
		spec: about(
			'Before a trick: its leader leads one suit if they can, even one that can’t lead yet.',
			obj({ kind: oneOf(['lead-suit']), suit: about('The suit, by its id.', STR) })
		)
	},
	{
		label: 'Take a card',
		tag: 'take',
		spec: about(
			'Before a trick: takes a random card from a player, and gives one back.',
			obj({ kind: oneOf(['take']) })
		)
	},
	{
		label: 'Force a card',
		tag: 'force',
		spec: about(
			'Before a trick: looks at two random cards of a player, and chooses the one they must play.',
			obj({ kind: oneOf(['force']) })
		)
	},
	{
		label: 'Gather and share out',
		tag: 'gather',
		spec: about(
			'Before a trick: takes a card from everyone, and gives each player one of them.',
			obj({ kind: oneOf(['gather']) })
		)
	}
);

const CARD_TEXT = {
	id: about('Lower-case letters, digits and hyphens.', STR),
	name: about('Its name.', STR),
	about: about('What it does, as the players read it.', STR)
};

/** Every part of a trick-taking game: how many play, and its own. */
export const TRICK_PARTS = {
	setup: gamePart(SETUP_CHOICE),
	deck: gamePart(
		about(
			'The cards: every rank in every suit.',
			obj({
				suits: about(
					'The suits, in the order a hand is sorted.',
					list(
						obj({
							id: about('Lower-case letters, digits and hyphens.', STR),
							one: about('The suit’s name, for one card (“Heart”).', STR),
							many: about('The suit’s name (“Hearts”).', STR),
							icon: about('One symbol or emoji.', STR),
							colour: opt(
								about('What its cards are printed in; black when left out.', oneOf(SUIT_COLOURS))
							)
						})
					)
				),
				low: about('The lowest rank.', COUNT),
				high: about('The highest rank.', COUNT),
				names: opt(about('What a rank is called, by its number (“12”: “Q”).', byKey(STR))),
				without: opt(
					about(
						'Cards left out at some player counts, so the deck deals evenly.',
						list(
							obj({
								players: about('The player counts.', NUMS),
								ranks: opt(about('Ranks left out of every suit.', NUMS)),
								cards: opt(CARDS)
							})
						)
					)
				),
				deal: opt(
					about('How many cards each player is dealt; as many as go round when left out.', COUNT)
				)
			})
		)
	),
	pass: gamePart(
		about(
			'What each round passes before its first trick, starting over after the last.',
			list(SENDS)
		),
		[]
	),
	lead: gamePart(
		about(
			'Who leads the first trick of a round.',
			obj({
				by: about(
					'The player left of the dealer, whoever has the fewest points, whoever won the last trick, or whoever holds a card.',
					oneOf(['dealer', 'fewest', 'last-trick', 'card'])
				),
				card: opt(about('The card that leads, by its id. It must be played first.', STR))
			})
		)
	),
	play: gamePart(
		about('How a trick is played and won, beyond following suit if able.', optObj(PLAY)),
		{}
	),
	points: gamePart(
		about(
			'What the cards won are worth at the end of a round.',
			obj({
				suits: opt(POINTS.suits),
				cards: opt(POINTS.cards),
				trick: opt(POINTS.trick),
				none: opt(POINTS.none),
				double: opt(POINTS.double),
				pairs: opt(POINTS.pairs),
				all: opt(
					about(
						'Winning every card worth points scores this instead.',
						obj({
							winner: about('For whoever did it.', INT),
							others: opt(about('Added to everyone else.', INT))
						})
					)
				)
			})
		)
	),
	end: gamePart(
		about(
			'When the game is over, and who has won.',
			obj({
				rounds: opt(about('After this many rounds.', COUNT)),
				points: opt(about('Once someone has this many points.', COUNT)),
				wins: about('Who wins.', oneOf(['fewest', 'most'])),
				clean: opt(about('A tie goes to whoever had the most rounds of 0 or less.', T))
			})
		)
	),
	twists: gamePart(
		about(
			'Round cards: a different one each round, drawn at random, whose rules come before the game’s.',
			list(
				obj({
					...CARD_TEXT,
					final: opt(about('Only ever the last round’s.', T)),
					pass: opt(SENDS),
					play: opt(about('What it changes in how a trick is played.', optObj(PLAY))),
					points: opt(
						about(
							'What it changes in the points.',
							optObj({ ...POINTS, noAll: about('No reward for winning every one.', T) })
						)
					)
				})
			)
		),
		[]
	),
	powers: gamePart(
		about(
			'Powers, one for each player, usable once a round. They come before every other rule.',
			obj({
				offer: about('How many each player is dealt, to keep one.', COUNT),
				cards: about(
					'The powers.',
					list(obj({ ...CARD_TEXT, does: about('What it does.', POWER) }))
				)
			})
		),
		{ offer: 1, cards: [] }
	)
} as const;

export type PlayRules = SpecValue<(typeof TRICK_PARTS)['play']['spec']>;
export type PowerEffect = SpecValue<typeof POWER>;
