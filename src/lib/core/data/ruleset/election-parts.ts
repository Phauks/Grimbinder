/**
 * The rounds of an election game: a leader nominates, everyone votes at once, and the chosen
 * seats play secret cards onto public tracks (`core/elections/`). A government enacts cards
 * from a deck (`policies`, as Secret Hitler does) or a team goes on quests (`quests`, as Avalon
 * does); a game sets one of them. The rest of the file is what every game has: its teams
 * (`alignments`), roles (`types`) and setup sheet (`setup`).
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
	T
} from '#lib/core/data/field-spec.ts';
import { TEAM_FIELDS } from './parts/alignments.ts';
import { gamePart } from './parts/part.ts';
import { SETUP_TABLE } from './parts/setup.ts';
import { TYPE_FIELDS } from './parts/types.ts';

/** What a full track space may hand the leader; `none` for a space that gives nothing. */
export const POWERS = ['none', 'investigate', 'special-election', 'peek', 'execute'] as const;

const CARD = obj({
	id: about('Lower-case id the rest of the part names.', STR),
	name: about('Its name, as players read it.', STR),
	alignment: about('The side it counts for.', STR),
	playedBy: opt(about('Only these sides may play it; anyone when left out.', STRS)),
	fails: opt(about('Enough of these played sink a quest.', T))
});

const POLICIES = about(
	'The leader draws cards from a deck and discards one; the partner enacts one of the rest.',
	obj({
		cards: list(CARD),
		deck: about('How many of each card the deck holds.', byKey(COUNT)),
		draw: about('The cards the leader draws.', COUNT),
		tracks: about(
			'One for each card: how many enacted fill it, which wins for the card’s side.',
			list(
				obj({
					card: STR,
					length: COUNT,
					powers: opt(
						about(
							'By table size, smallest first: tables of at most `upTo` players use `spaces`.',
							list(obj({ upTo: COUNT, spaces: list(oneOf(POWERS)) }))
						)
					)
				})
			)
		),
		veto: opt(
			about(
				'Once this many of a card are enacted, the partner may ask to veto.',
				obj({ card: STR, from: NUM })
			)
		),
		electedWin: opt(
			about(
				'This role elected partner, once this many of a card are enacted, wins for its side.',
				obj({ role: STR, card: STR, from: NUM })
			)
		),
		killedWin: opt(about('This role killed wins for a side.', obj({ role: STR, alignment: STR })))
	})
);

const QUESTS = about(
	'The leader picks a team, who may include the leader; each plays one card face down.',
	obj({
		cards: list(CARD),
		sizes: about('The team’s size on each quest, by player count.', byKey(NUMS)),
		moreFails: opt(
			about(
				'This quest (from 1) needs more than one failing card at tables of `from` players or more.',
				obj({ quest: COUNT, from: COUNT, fails: COUNT })
			)
		),
		wins: about('The quests a side must win.', COUNT),
		lastChance: opt(
			about(
				'Once the other side has won its quests, this role names a player: naming the target role wins.',
				obj({ role: STR, target: STR })
			)
		)
	})
);

const ELECTION = about(
	'The rounds of a game of elections.',
	obj({
		words: about(
			'The game’s own words for its rounds.',
			obj({
				leader: STR,
				partner: about('A nominated player: the partner, or one of the team.', STR),
				partnerShort: about('The same as a mark on a seat, where room is short.', STR),
				yes: STR,
				no: STR,
				round: about('A round’s name, with {number} where its number goes.', STR),
				failTrack: about('The count of failed votes in a row.', STR),
				failShort: about('The same where room is short.', STR)
			})
		),
		leaderLimitAbove: opt(
			about(
				'Term limits: the last elected partner can’t be nominated, nor the last elected leader while more than this many live. None when left out.',
				NUM
			)
		),
		failLimit: about('Failed votes in a row that enact the top card, or win for a side.', COUNT),
		failLimitWins: opt(about('The side that wins at the limit.', STR)),
		policies: opt(POLICIES),
		quests: opt(QUESTS)
	})
);

/** Every part of an election game: the shared ones, in the same words, and its rounds. */
export const ELECTION_PARTS = {
	alignments: gamePart(about('The sides of the game.', list(obj(TEAM_FIELDS)))),
	types: gamePart(
		about(
			'The roles players are dealt.',
			list(
				obj({
					...TYPE_FIELDS,
					sees: opt(about('The roles whose players it learns at the start.', STRS)),
					seesUpTo: opt(
						about('It learns them only at tables of at most this many players.', COUNT)
					),
					seesAs: opt(
						about(
							'What it learns of them: each one’s role, or only their side. Their role when left out.',
							oneOf(['role', 'team'])
						)
					)
				})
			)
		)
	),
	setup: gamePart(SETUP_TABLE),
	election: gamePart(ELECTION)
} as const;
