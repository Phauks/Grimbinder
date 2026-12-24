/**
 * Numbers the game keeps for each player, such as lives, money or mana (Trevor, 2026-12-24:
 * "enable players to have stat values like money, lives, mana, etc."). Everyone starts with the
 * same; the Storyteller changes any of them by hand, and a stat may go up by itself as a day or
 * night starts, or kill a player who runs out. `seen` says who is told each one (Trevor,
 * 2026-12-24: "Sometimes this info will be public, other times it would not be"). A game that
 * leaves the part out keeps none.
 */
import { about, COUNT, list, obj, oneOf, opt, STR, upTo } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

/** The most any stat may reach: the numbers sit under a name on the board. */
export const MOST_STAT = 99;
/** The most stats a game keeps, so they fit under a player's name on a phone. */
export const MOST_STATS = 4;
/** The longest name and icon a stat may have. */
export const STAT_NAME_LENGTH = 24;
export const STAT_ICON_LENGTH = 16;

export const PLAYER_STATS = gamePart(
	about(
		'Numbers kept for each player, such as lives, money or mana; no more than 4.',
		list(
			obj({
				id: about('A lower-case id that no other stat in the game has.', STR),
				name: about('Its name, as players read it.', STR),
				icon: about('An emoji, shown beside the number.', STR),
				start: about('What every player starts with.', upTo(MOST_STAT)),
				most: about('The highest it goes, up to 99.', upTo(MOST_STAT)),
				eachDay: opt(
					about('How much each living player gains as a day starts. Leave it out for none.', COUNT)
				),
				eachNight: opt(
					about(
						'How much each living player gains as a night starts, after the first. Leave it out for none.',
						COUNT
					)
				),
				seen: about(
					'Who sees it: `everyone`, its `player` alone, or the `host` alone. The host always does.',
					oneOf(['everyone', 'player', 'host'])
				),
				atZero: about(
					'What happens to a player it runs out for: `nothing`, or they `die`.',
					oneOf(['nothing', 'die'])
				)
			})
		)
	),
	[]
);
