/**
 * A made-up trick-taking game the tests play beside Hearts (`testing/games`): a card each round and a
 * power for each player, using every kind the engine has.
 */
import { readTrick, type TrickRules } from '#lib/core/data/ruleset/read-trick.ts';

const suit = (id: string, one: string, many: string, icon: string) => ({ id, one, many, icon });

const words = (id: string) => ({ id, name: id, about: id });

export const MASKS = {
	id: 'masks',
	name: 'Masks',
	version: 1,
	source: '',
	setup: { min: 3, max: 6 },
	deck: {
		suits: [
			suit('moons', 'Moon', 'Moons', '🌙'),
			suit('masks', 'Mask', 'Masks', '🎭'),
			suit('leaves', 'Leaf', 'Leaves', '🍃'),
			suit('cats', 'Cat', 'Cats', '🐈')
		],
		low: 1,
		high: 12,
		without: [
			{ players: [3], ranks: [1, 11, 12] },
			{ players: [4, 5], ranks: [11, 12] }
		]
	},
	pass: [[{ count: 2, to: 'left' }]],
	lead: { by: 'fewest' },
	play: { closed: ['masks'] },
	points: { suits: { masks: 1 }, cards: { 'cats-8': 5 }, all: { winner: -10 } },
	end: { rounds: 5, wins: 'fewest', clean: true },
	twists: [
		{ ...words('plain') },
		{ ...words('trump'), play: { trump: 'moons' } },
		{ ...words('second'), play: { wins: 'second' } },
		{ ...words('furthest'), play: { wins: 'furthest' } },
		{ ...words('off-suit'), play: { wins: 'off-suit' } },
		{ ...words('lowest'), play: { wins: 'lowest' } },
		{ ...words('bouquet'), play: { follows: true } },
		{ ...words('twice'), play: { twice: true } },
		{
			...words('hidden'),
			pass: [
				{ count: 1, to: 'left' },
				{ count: 1, to: 'right' }
			],
			play: { hidden: true }
		},
		{ ...words('ends'), play: { ends: true } },
		{ ...words('parity'), play: { parity: true } },
		{ ...words('flips'), play: { flips: 6 } },
		{ ...words('wild'), play: { wild: 'leaves' } },
		{ ...words('late'), play: { keep: 3 } },
		{ ...words('chairs'), play: { pass: [{ count: 1, to: 'right' }] } },
		{ ...words('no-trick'), points: { none: 5 } },
		{ ...words('last-card'), play: { aside: { count: 1 } } },
		{ ...words('halves'), play: { aside: {} } },
		{ ...words('halves-swapped'), play: { aside: { to: 'right' } } },
		{ ...words('shown'), play: { show: true } },
		{ ...words('pot'), play: { pot: 1 } },
		{ ...words('trade'), play: { trade: true } },
		{ ...words('double'), points: { double: ['masks'] } },
		{ ...words('pairs'), points: { pairs: { suit: 'masks', with: 'moons', same: 3, other: 2 } } },
		{ ...words('cats'), final: true, points: { suits: { cats: 1 }, cards: { 'cats-8': 6 } } },
		{ ...words('no-all'), final: true, points: { noAll: true } }
	],
	powers: {
		offer: 1,
		cards: [
			{ ...words('reverse'), does: { kind: 'reverse' } },
			{ ...words('name-suit'), does: { kind: 'name-suit' } },
			{ ...words('name-leader'), does: { kind: 'name-leader' } },
			{ ...words('above'), does: { kind: 'above', rank: 5 } },
			{ ...words('zero'), does: { kind: 'zero', most: 7 } },
			{ ...words('any-card'), does: { kind: 'any-card' } },
			{ ...words('swap'), does: { kind: 'swap', not: ['cats-8'] } },
			{ ...words('redeal'), does: { kind: 'redeal', not: ['cats-8'] } },
			{ ...words('lead-suit'), does: { kind: 'lead-suit', suit: 'masks' } },
			{ ...words('take'), does: { kind: 'take' } },
			{ ...words('force'), does: { kind: 'force' } },
			{ ...words('gather'), does: { kind: 'gather' } }
		]
	}
};

export function rulesOf(file: unknown): TrickRules {
	const read = readTrick(file);
	if (!read.ok) throw new Error(read.issues.join('\n'));
	return read.rules;
}
