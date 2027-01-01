/** One trick: which cards may be played to it, and who takes it, under each rule a file can set. */
import type { PlayRules } from '#lib/core/data/ruleset/trick-parts.ts';
import { describe, expect, it } from 'vitest';
import { playable, trickWinner, type Hand, type Trick } from './trick.ts';

/** A trick led by seat 0, one card from each seat in turn; `*` marks a card counted as 0. */
const trick = (cards: string, more: Partial<Trick> = {}, players = 9): Trick => ({
	leader: 0,
	plays: cards
		.split(' ')
		.filter(Boolean)
		.map((card, at) => ({
			seat: at % players,
			card: card.replace(/\*$/, ''),
			...(card.endsWith('*') ? { zero: true as const } : {})
		})),
	...more
});

describe('who takes a trick', () => {
	it.each<[string, PlayRules, string, number, Partial<Trick>?]>([
		['the highest card of the suit led', {}, 'a-3 a-9 b-12 a-5', 1],
		['the leader when nobody followed', {}, 'a-3 b-9 c-12', 0],
		['the lowest, when the file says', { wins: 'lowest' }, 'a-3 a-9 b-1 a-2', 3],
		['the highest trump', { trump: 'b' }, 'a-9 b-2 b-4 a-12', 2],
		['the suit led, with no trump down', { trump: 'b' }, 'a-9 c-2 a-12', 2],
		['the second highest', { wins: 'second' }, 'a-3 a-9 b-12 a-5', 3],
		['the leader, with no second', { wins: 'second' }, 'a-3 b-9 b-12', 0],
		['the furthest from the card led', { wins: 'furthest' }, 'a-6 a-9 a-1 b-12', 2],
		['the higher of two as far', { wins: 'furthest' }, 'a-6 a-4 a-8', 2],
		['the furthest of any suit, when nobody followed', { wins: 'furthest' }, 'a-6 b-7 c-12', 2],
		['the highest card that did not follow', { wins: 'off-suit' }, 'a-9 b-2 c-4 a-12', 2],
		['the first played of two as high', { wins: 'off-suit' }, 'a-9 b-4 c-4', 1],
		['the suit led, when everyone followed', { wins: 'off-suit' }, 'a-9 a-4', 0],
		['a wild card', { wild: 'c' }, 'a-9 c-10 b-12', 1],
		['the last suit turned to', { follows: true }, 'a-9 b-2 b-4', 2],
		['a suit turned back to', { follows: true }, 'a-9 b-2 a-1', 0],
		['the lowest, turned over by one card', { flips: 6 }, 'a-9 a-6 a-2', 2],
		['the highest, turned over twice', { flips: 6 }, 'a-9 a-6 b-6 a-2', 0],
		['the lowest, turned over by a power', {}, 'a-9 a-4 b-1', 1, { reversed: true }],
		['the highest, by a power and a card', { flips: 6 }, 'a-9 a-6', 0, { reversed: true }],
		['not a card counted as 0', {}, 'a-3 a-7*', 0],
		['a card counted as 0, low cards winning', {}, 'a-1 a-7*', 1, { reversed: true }]
	])('goes to %s', (_, rules, cards, winner, more) => {
		expect(trickWinner(trick(cards, more), rules)).toBe(winner);
	});

	it('adds up two cards each, of the suit led only', () => {
		// Seat 0: 3 + 4. Seat 1: 9, its other card off suit. Seat 2: 6 + 2.
		expect(trickWinner(trick('a-3 a-9 a-6 a-4 b-12 a-2', {}, 3), { twice: true })).toBe(1);
		// 7 and 7: the one with the highest card.
		expect(trickWinner(trick('a-3 a-5 a-4 a-2', {}, 2), { twice: true })).toBe(1);
	});
});

describe('the cards a player may play', () => {
	const hand = (cards: string, more: Partial<Hand> = {}): Hand => ({
		seat: 5,
		cards: cards.split(' '),
		broken: [],
		...more
	});
	const closed = { closed: ['b'] };
	it.each<[string, PlayRules, string, Hand, string, Partial<Trick>?]>([
		['follows suit', {}, 'a-3', hand('a-1 a-9 b-2'), 'a-1 a-9'],
		['plays anything when unable', {}, 'a-3', hand('b-2 c-9'), 'b-2 c-9'],
		['leads anything', {}, '', hand('a-1 b-2'), 'a-1 b-2'],
		['leads no closed suit', closed, '', hand('a-1 b-2'), 'a-1'],
		['leads one once it is broken', closed, '', hand('a-1 b-2', { broken: ['b'] }), 'a-1 b-2'],
		['leads one holding nothing else', closed, '', hand('b-1 b-2'), 'b-1 b-2'],
		['starts with the card the game does', {}, '', hand('a-1 b-2', { first: 'a-1' }), 'a-1'],
		['may always play a wild card', { wild: 'c' }, 'a-3', hand('a-1 b-2 c-3'), 'a-1 c-3'],
		['holding only a wild one, must', { wild: 'c' }, 'a-3', hand('b-2 c-3'), 'c-3'],
		['plays an end of a suit', { ends: true }, 'a-3', hand('a-1 a-5 a-9 b-2'), 'a-1 a-9'],
		['leads an end of any suit', { ends: true }, '', hand('a-1 a-5 a-9 b-2'), 'a-1 a-9 b-2'],
		['follows odd with odd', { parity: true }, 'a-3', hand('a-1 a-4 b-5'), 'a-1'],
		['suit before parity', { parity: true }, 'a-3', hand('a-2 a-4 b-5'), 'a-2 a-4'],
		['parity alone when void', { parity: true }, 'a-3', hand('b-2 c-5'), 'c-5'],
		['follows the last new suit', { follows: true }, 'a-3 b-4', hand('a-2 b-5'), 'b-5'],
		['leads the suit named', closed, '', hand('a-1 b-2 c-3'), 'b-2', { suit: 'b' }],
		[
			'plays above a rank, suit first',
			{},
			'a-3',
			hand('a-1 a-9 b-12'),
			'a-9',
			{ above: { rank: 5, by: 0 } }
		],
		[
			'plays low when nothing is above',
			{},
			'a-3',
			hand('a-1 b-12'),
			'a-1',
			{ above: { rank: 5, by: 0 } }
		],
		[
			'is free of their own power',
			{},
			'a-3',
			hand('a-1 a-9'),
			'a-1 a-9',
			{ above: { rank: 5, by: 5 } }
		]
	])('%s', (_, rules, down, held, may, more) => {
		expect(playable(trick(down, more), rules, held).join(' ')).toBe(may);
	});
});
