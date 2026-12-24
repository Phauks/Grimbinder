/**
 * Players who arrive once the game is under way, or past its largest table, and how they are
 * treated (Trevor, 2026-12-24: "Travelers needs a generic name for late arriving players, and how
 * they are treated"). Every game calls them late players; a type of their own (`role: joins`) gives
 * them the game's own name, as Clocktower's Travellers do. A game that leaves the part out treats
 * them as anyone else (Trevor, 2026-12-18: a part left out does nothing).
 */
import { about, B, obj, oneOf } from '#lib/core/data/field-spec.ts';
import { gamePart } from './part.ts';

/** What a game with no type of its own for them calls them. */
export const LATE_PLAYER = { one: 'Late player', many: 'Late players' } as const;

export const LATE_PLAYERS = gamePart(
	about(
		'Players who arrive after the game starts, or past its largest table.',
		obj({
			join: about(
				'How late a player may join: `never`, `before-first-night`, or `any-time`.',
				oneOf(['never', 'before-first-night', 'any-time'])
			),
			character: about(
				'What they play: `own-type`, a character of the type that joins, or `as-dealt`, one of the game’s ordinary characters.',
				oneOf(['own-type', 'as-dealt'])
			),
			team: about(
				'Who chooses their team: the `host`, or their `character` says it.',
				oneOf(['host', 'character'])
			),
			known: about('Everyone sees their character as soon as they join.', B),
			removed: about(
				'How the town removes them: `same-vote`, as anyone, or `exile`, where half of all players, the dead included, must agree and nobody’s vote is spent.',
				oneOf(['same-vote', 'exile'])
			),
			counted: about('They count as living players when a team wins at few alive.', B)
		})
	),
	{
		join: 'any-time',
		character: 'as-dealt',
		team: 'character',
		known: false,
		removed: 'same-vote',
		counted: true
	}
);
