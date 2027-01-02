/**
 * The rounds of an election game: a leader nominates, everyone votes at once, and the chosen
 * seats play secret cards onto public tracks (`core/elections/`). A government enacts cards
 * from a deck (`policies`, as Crooked Council does) or a team goes on quests (`quests`, as Dry County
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
	PICTURE,
	STR,
	STRS,
	T
} from '#lib/core/data/field-spec.ts';
import { TEAM_FIELDS } from './parts/alignments.ts';
import { gamePart } from './parts/part.ts';
import { SETUP_RULES } from './parts/setup.ts';
import { TYPE_FIELDS } from './parts/types.ts';

/** What a full track space may hand the leader; `none` for a space that gives nothing. */
export const POWERS = ['none', 'investigate', 'special-election', 'peek', 'execute'] as const;

const picture = (what: string) =>
	opt(
		about(
			`${what}: a link, or one of the app’s own, such as /data/icons/emoji/scroll.svg.`,
			PICTURE
		)
	);

const CARD = obj({
	id: about('Lower-case id the rest of the part names.', STR),
	name: about('Its name, as players read it.', STR),
	alignment: about('The side it counts for.', STR),
	playedBy: opt(about('Only these sides may play it; anyone when left out.', STRS)),
	fails: opt(about('Enough of these played sink a quest.', T)),
	image: picture('Its picture')
});

const CARDS = about('The cards of the game.', list(CARD));

const POLICIES = about(
	'The leader draws cards from a deck and discards one; the partner enacts one of the rest.',
	obj({
		cards: CARDS,
		deck: about('How many of each card the deck holds.', byKey(COUNT)),
		draw: about('The cards the leader draws.', COUNT),
		tracks: about(
			'One for each card: how many enacted fill it, which wins for the card’s side.',
			list(
				obj({
					card: about('The card that fills it.', STR),
					length: about('How many spaces it has.', COUNT),
					powers: opt(
						about(
							'By table size, smallest first: tables of at most upTo players use its spaces.',
							list(
								obj({
									upTo: about('The most players at the table.', COUNT),
									spaces: about(
										`What each space hands the leader once it fills, from the first: ${POWERS.join(', ')}. Spaces past the end of the list hand out nothing.`,
										list(oneOf(POWERS))
									)
								})
							)
						)
					)
				})
			)
		),
		veto: opt(
			about(
				'Once this many of a card are enacted, the partner may ask to veto.',
				obj({
					card: about('The card that is counted.', STR),
					from: about('How many must be enacted.', NUM)
				})
			)
		),
		electedWin: opt(
			about(
				'This role elected partner, once this many of a card are enacted, wins for its side.',
				obj({
					role: about('The role elected partner.', STR),
					card: about('The card that is counted.', STR),
					from: about('How many must be enacted.', NUM)
				})
			)
		),
		killedWin: opt(
			about(
				'This role killed wins for a side.',
				obj({
					role: about('The role killed.', STR),
					alignment: about('The side that wins.', STR)
				})
			)
		)
	})
);

const QUESTS = about(
	'The leader picks a team, who may include the leader; each plays one card face down.',
	obj({
		cards: CARDS,
		sizes: about('The team’s size on each quest, by player count.', byKey(NUMS)),
		moreFails: opt(
			about(
				'One quest needs more than one failing card at larger tables.',
				obj({
					quest: about('Which quest, the first being 1.', COUNT),
					from: about('The fewest players at the table.', COUNT),
					fails: about('How many failing cards sink it.', COUNT)
				})
			)
		),
		wins: about('The quests a side must win.', COUNT),
		lastChance: opt(
			about(
				'Once the other side has won its quests, this role names a player: naming the target role wins.',
				obj({
					role: about('The role that names a player.', STR),
					target: about('The role it has to find.', STR)
				})
			)
		)
	})
);

/** Pictures for what `words` names, by the same names, and the backs of the game's cards. */
const PICTURES = about(
	'Pictures on the table. Each one left out is the app’s own, or none.',
	obj({
		back: picture('The back of a card'),
		roleBack: picture('The back of a role'),
		leader: picture('Beside the leader’s title'),
		partner: picture('Beside a nominated player’s title'),
		yes: picture('The vote for'),
		no: picture('The vote against'),
		failTrack: picture('The marker that counts failed votes'),
		investigate: picture('The power to see a player’s team'),
		specialElection: picture('The power to choose the next leader'),
		peek: picture('The power to see the top cards'),
		execute: picture('The power to kill a player')
	})
);

const ELECTION = about(
	'The rounds of a game of elections.',
	obj({
		words: about(
			'The game’s own words for its rounds.',
			obj({
				leader: about('The player who nominates.', STR),
				partner: about('A nominated player: the partner, or one of the team.', STR),
				partnerShort: opt(
					about(
						'The same as a mark on a seat, where room is short. The partner’s name when left out.',
						STR
					)
				),
				yes: about('A vote for.', STR),
				no: about('A vote against.', STR),
				round: about('A round’s name, with {number} where its number goes.', STR),
				quests: opt(
					about(
						'What its rounds are together, over their track. The app’s own word when left out.',
						STR
					)
				),
				failTrack: about('The count of failed votes in a row.', STR),
				failShort: about('The same where room is short.', STR),
				investigate: opt(
					about('The power to see a player’s team. The app’s own words when left out.', STR)
				),
				specialElection: opt(
					about('The power to choose the next leader. The app’s own words when left out.', STR)
				),
				peek: opt(about('The power to see the top cards. The app’s own words when left out.', STR)),
				execute: opt(about('The power to kill a player. The app’s own words when left out.', STR)),
				executed: opt(
					about(
						'What was done to a player it killed, as in “Ana was …”. The app’s own words when left out.',
						STR
					)
				)
			})
		),
		pictures: opt(PICTURES),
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
					alignment: about('The side its players are on.', STR),
					sees: opt(about('The roles whose players it learns at the start.', STRS)),
					seesUpTo: opt(
						about('It learns them only at tables of at most this many players.', COUNT)
					),
					seesAs: opt(
						about(
							'What it learns of them: each one’s role, or only their side. Their role when left out.',
							oneOf(['role', 'team'])
						)
					),
					image: picture('Its picture')
				})
			)
		)
	),
	setup: gamePart(SETUP_RULES),
	election: gamePart(ELECTION)
} as const;
