/**
 * What a vote counts for and who may vote (M9a): the `voteWeight` part (the Vote Snatcher,
 * Vote Snatcher; the Election Official, /Election Official; the Dunce Hat,
 * /God_of_Ug) and the `voter` part (the Hired Hand, /Hired Hand; the Agitator, /Agitator; the Panhandler,
 * /Panhandler), read by `voteWorth`, `tallyOf` and `voteHints`.
 */
import { describe, expect, it } from 'vitest';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import type { DayEntry } from '#lib/core/model/types.ts';
import { voteHints, voteNotes, voteWorth } from './vote-weights.ts';
import { tallyOf } from '#lib/core/item-tests/votes.ts';

type Nomination = Extract<DayEntry, { kind: 'nomination' }>;

const latest = (s: Scenario) =>
	s.game.today.entries.findLast((e): e is Nomination => e.kind === 'nomination')!;

/** Records who voted on the latest nomination. */
const votes = (s: Scenario, ...voters: SeatRef[]) =>
	s.do((at) => ({
		type: 'RecordVotes',
		entryId: latest(at).entryId,
		voters: voters.map((v) => at.seat(v))
	}));

const hintOf = (s: Scenario, ref: SeatRef) =>
	voteHints(s.game, s.characters).find((h) => h.seatId === s.seat(ref))!;

const cast = [
	'votesnatcher',
	'electionofficial',
	'cardcounter',
	'pianoplayer',
	'deputy',
	'outlaw',
	'apothecary'
];

describe('voteWorth', () => {
	it('is 1 for a vote nobody changed', () => {
		const s = scenario(cast);
		expect(voteWorth(s.game, s.seat('cardcounter'), s.characters)).toBe(1);
	});

	// Vote Snatcher: the chosen player's vote takes one away. Election Official: it counts as three.
	it('follows the Vote Snatcher’s and Election Official’s reminders, and multiplies both on one player', () => {
		const s = scenario(cast).reminder('cardcounter', 'votesnatcher', 'Negative Vote');
		expect(voteWorth(s.game, s.seat('cardcounter'), s.characters)).toBe(-1);
		const both = s.reminder('cardcounter', 'electionofficial', '3 Votes');
		expect(voteWorth(both.game, both.seat('cardcounter'), both.characters)).toBe(-3);
		const pianoplayer = s.reminder('pianoplayer', 'electionofficial', '3 Votes');
		expect(
			voteWorth(pianoplayer.game, pianoplayer.seat('pianoplayer'), pianoplayer.characters)
		).toBe(3);
	});

	// Vote Snatcher: the negative vote ends at once when the Vote Snatcher dies; a drunk or poisoned Vote Snatcher's
	// ability does nothing either.
	it('ignores a reminder whose character is dead, drunk or poisoned', () => {
		const s = scenario(cast).reminder('cardcounter', 'votesnatcher', 'Negative Vote');
		const dead = s.dies('votesnatcher', 'exile');
		expect(voteWorth(dead.game, dead.seat('cardcounter'), dead.characters)).toBe(1);
		const poisoned = s.poisoned('votesnatcher');
		expect(voteWorth(poisoned.game, poisoned.seat('cardcounter'), poisoned.characters)).toBe(1);
	});

	// Dunce Hat: the hat's wearer votes twice. A Loric has no seat, so its token always counts.
	it('counts the Ug hat’s wearer twice', () => {
		const s = scenario(['cardcounter', 'pianoplayer', 'deputy', 'outlaw', 'apothecary'])
			.rule('duncehat')
			.reminder('deputy', 'duncehat', 'Hat');
		expect(voteWorth(s.game, s.seat('deputy'), s.characters)).toBe(2);
	});

	// Election Official example 3: a dead chosen player's one vote counts as three.
	it('weights a dead player’s ghost vote too', () => {
		const s = scenario(cast)
			.dies('deputy', 'outlaw')
			.reminder('deputy', 'electionofficial', '3 Votes');
		expect(voteWorth(s.game, s.seat('deputy'), s.characters)).toBe(3);
	});
});

describe('tallyOf', () => {
	it('is undefined until votes are recorded', () => {
		const s = scenario(cast).nominate('cardcounter', 'outlaw');
		expect(tallyOf(s.game, latest(s), s.characters)).toBeUndefined();
	});

	it('adds up each voter’s worth, in seat order', () => {
		const s = votes(
			scenario(cast)
				.reminder('cardcounter', 'votesnatcher', 'Negative Vote')
				.nominate('deputy', 'outlaw'),
			'deputy',
			'cardcounter',
			'pianoplayer'
		);
		expect(tallyOf(s.game, latest(s), s.characters)).toEqual({
			total: 1,
			votes: [
				{ seatId: s.seat('cardcounter'), worth: -1 },
				{ seatId: s.seat('pianoplayer'), worth: 1 },
				{ seatId: s.seat('deputy'), worth: 1 }
			]
		});
	});

	// Ghost Rider: killed by the Demon, they vote twice without a token.
	it('counts a Ghost Rider killed by the Demon twice', () => {
		const s = votes(
			scenario(['ghostrider', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary'])
				.dies('ghostrider', 'outlaw')
				.nominate('cardcounter', 'outlaw'),
			'ghostrider'
		);
		expect(tallyOf(s.game, latest(s), s.characters)?.total).toBe(2);
	});
});

describe('voteHints', () => {
	it('lists every seat in play with its worth and what changes it', () => {
		const s = scenario(cast).reminder('cardcounter', 'electionofficial', '3 Votes');
		const hints = voteHints(s.game, s.characters);
		expect(hints).toHaveLength(cast.length);
		expect(hintOf(s, 'cardcounter')).toEqual({
			seatId: s.seat('cardcounter'),
			worth: 3,
			worthFrom: ['electionofficial']
		});
		expect(hintOf(s, 'pianoplayer')).toEqual({
			seatId: s.seat('pianoplayer'),
			worth: 1,
			worthFrom: []
		});
	});

	it('marks a dead player’s ghost vote unused, used, or free', () => {
		const s = scenario(['ghostrider', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary'])
			.dies('ghostrider', 'outlaw')
			.dies('cardcounter', 'outlaw');
		expect(hintOf(s, 'cardcounter').ghostVote).toBe('unused');
		expect(hintOf(s, 'ghostrider').ghostVote).toBe('free');
		const spent = s.do((at) => ({ type: 'SpendGhostVote', seatId: at.seat('cardcounter') }));
		expect(hintOf(spent, 'cardcounter').ghostVote).toBe('used');
	});

	// Hired Hand: votes only with the Master; once dead, freely with their ghost vote.
	it('names the Hired Hand’s Master, while the Hired Hand’s ability works', () => {
		const s = scenario([
			'hiredhand',
			'cardcounter',
			'pianoplayer',
			'outlaw',
			'apothecary'
		]).reminder('pianoplayer', 'hiredhand', 'Master');
		expect(hintOf(s, 'hiredhand').onlyWith).toEqual({
			characterId: 'hiredhand',
			seats: [s.seat('pianoplayer')]
		});
		expect(hintOf(s.dies('hiredhand', 'outlaw'), 'hiredhand').onlyWith).toBeUndefined();
		expect(hintOf(s.poisoned('hiredhand'), 'hiredhand').onlyWith).toBeUndefined();
	});

	// Agitator: must vote with 5 or more alive (Travellers count), free with 4 or fewer.
	it('says the Agitator must vote only while 5 or more players live', () => {
		const s = scenario([
			'agitator',
			'cardcounter',
			'pianoplayer',
			'deputy',
			'outlaw',
			'apothecary'
		]);
		expect(hintOf(s, 'agitator').mustVote).toEqual({ characterId: 'agitator' });
		const five = s.dies('cardcounter', 'outlaw');
		expect(hintOf(five, 'agitator').mustVote).toEqual({ characterId: 'agitator' });
		const four = five.dies('pianoplayer', 'outlaw');
		expect(hintOf(four, 'agitator').mustVote).toBeUndefined();
	});

	// Panhandler: needs a vote token while alive; a dead Panhandler votes with their ghost vote.
	it('gives the Panhandler’s vote tokens while alive', () => {
		const s = scenario(['panhandler', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary']);
		expect(hintOf(s, 'panhandler').needsToken).toEqual({ characterId: 'panhandler', tokens: 0 });
		const given = s
			.dies('cardcounter', 'outlaw')
			.do((at) => ({
				type: 'GiveVoteToken',
				from: at.seat('cardcounter'),
				to: at.seat('panhandler')
			}));
		expect(hintOf(given, 'panhandler').needsToken).toEqual({
			characterId: 'panhandler',
			tokens: 1
		});
		const dead = given.dies('panhandler', 'outlaw');
		expect(hintOf(dead, 'panhandler').needsToken).toBeUndefined();
		expect(hintOf(dead, 'panhandler').ghostVote).toBe('unused');
	});
});

// Votes are run outside the app (Trevor, 2026-11-01), so the Storyteller counts from notes.
describe('voteNotes', () => {
	it('lists only the seats whose vote is unusual today', () => {
		const s = scenario([
			'hiredhand',
			'votesnatcher',
			'cardcounter',
			'pianoplayer',
			'outlaw',
			'apothecary'
		])
			.reminder('cardcounter', 'votesnatcher', 'Negative Vote')
			.reminder('pianoplayer', 'hiredhand', 'Master');
		expect(voteNotes(s.game, s.characters).map((n) => n.seatId)).toEqual([
			s.seat('hiredhand'),
			s.seat('cardcounter')
		]);
	});

	it('is empty when every vote counts once', () => {
		const s = scenario(cast);
		expect(voteNotes(s.game, s.characters)).toEqual([]);
	});
});
