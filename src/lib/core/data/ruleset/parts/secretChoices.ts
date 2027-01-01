/**
 * Choices players make in secret, each on their own device, that are then shown together (Trevor,
 * 2027-01-01: "players had to do rock paper scissors, make sure we have comparability as well for
 * a framework for something like that"): rock paper scissors, a bid, a vote with no hands up. The
 * Storyteller starts one at any time, and a character's rules may name one by its id
 * (`protects.choice`). The app has a few ready ones in every game (core/secret-choice/ready.ts);
 * one here with the same id plays in place of it. How one is won: core/secret-choice/outcome.ts.
 */
import { about, list, obj, oneOf, opt, STR, STRS, upTo } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

export const MOST_SECRET_CHOICES = 12;
/** The most things to choose between, so they fit the card in the middle of a phone's board. */
export const MOST_OPTIONS = 9;
/** The highest number a player may choose. */
export const MOST_CHOSEN_NUMBER = 20;
export const CHOICE_NAME_LENGTH = 30;
export const OPTION_NAME_LENGTH = 16;
export const OPTION_ICON_LENGTH = 40;

export const CHOICE_FROM = ['list', 'number', 'player'] as const;
export const CHOOSERS = ['two', 'alive', 'everyone', 'some'] as const;
export const CHOICE_WINS = ['beats', 'highest', 'lowest', 'alone', 'most', 'nobody'] as const;
export const CHOICE_DRAWS = ['again', 'nobody'] as const;
export const CHOICE_SEEN = ['everyone', 'players', 'host'] as const;

/** One of them, as the room also reads the one a Storyteller starts. */
export const SECRET_CHOICE = obj({
	id: about(
		'A lower-case id that no other choice in the game has. A character’s rules name it.',
		STR
	),
	name: about('Its name, as players read it.', STR),
	from: about(
		'What each player chooses: something from a `list`, a `number` or a `player`.',
		oneOf(CHOICE_FROM)
	),
	options: opt(
		about(
			'What a `list` holds, from 2 to 9.',
			list(
				obj({
					id: about('A lower-case id that nothing else in the list has.', STR),
					name: about('Its name, as players read it.', STR),
					icon: about(
						'An emoji, or the name of one of the app’s, such as `rock`; shown above its name.',
						STR
					),
					beats: opt(about('The ids of what it beats, as rock beats scissors.', STRS))
				})
			)
		)
	),
	most: opt(about('The highest `number`, up to 20. The lowest is 0.', upTo(MOST_CHOSEN_NUMBER))),
	who: about(
		'Who chooses to start with: `two` players, everyone `alive`, `everyone`, or `some`, whom the host picks.',
		oneOf(CHOOSERS)
	),
	wins: about(
		'Who wins: whose choice `beats` another, the `highest` or `lowest` number, whoever chose what nobody else did (`alone`), what `most` chose, or `nobody`.',
		oneOf(CHOICE_WINS)
	),
	draw: about('After a draw they play `again`, or `nobody` wins.', oneOf(CHOICE_DRAWS)),
	seen: about(
		'Who sees the choices: `everyone`, the `players` choosing, or the `host` alone. The host always does.',
		oneOf(CHOICE_SEEN)
	)
});

export const SECRET_CHOICES = gamePart(
	about(
		'Choices players make in secret, then see together, such as rock paper scissors or a bid; no more than 12.',
		list(SECRET_CHOICE)
	),
	[]
);
