/** What the Game designer lists of a trick-taking game, in the order it shows it. */
import type { PlayRules, PowerEffect } from '#lib/core/data/ruleset/trick-parts.ts';

/** How a trick is played and won: the game's own, and what a round card may change. */
export const PLAY_SETTINGS = [
	'wins',
	'trump',
	'wild',
	'closed',
	'follows',
	'hidden',
	'twice',
	'ends',
	'parity',
	'flips',
	'keep',
	'aside',
	'show',
	'pot',
	'trade',
	'pass'
] as const satisfies readonly (keyof PlayRules)[];

export const POWER_KINDS = [
	'reverse',
	'name-suit',
	'name-leader',
	'above',
	'zero',
	'any-card',
	'swap',
	'redeal',
	'lead-suit',
	'take',
	'force',
	'gather'
] as const satisfies readonly PowerEffect['kind'][];
