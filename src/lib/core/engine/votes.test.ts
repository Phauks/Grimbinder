/**
 * `RecordVotes` and `GiveVoteToken` (M9a): who voted on a nomination, the ghost votes and vote
 * tokens it spends, and warnings, never refusals, for a vote the rules forbid. A dead player
 * has one ghost vote; the Hired Hand votes
 * only with their Master (/Hired Hand), the Agitator must vote (/Agitator), the Panhandler needs a vote
 * token (/Panhandler), and the Ghost Rider killed by the Demon votes without one (/Ghost Rider).
 */
import { describe, expect, it } from 'vitest';
import { warned } from '#lib/core/model/fixtures.test-support.ts';
import type { DayEntry } from '#lib/core/model/types.ts';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import type { Command } from './commands.ts';

type Nomination = Extract<DayEntry, { kind: 'nomination' }>;

const latest = (s: Scenario) =>
	s.game.today.entries.findLast((e): e is Nomination => e.kind === 'nomination')!;

const record = (s: Scenario, voters?: SeatRef[]): Command => ({
	type: 'RecordVotes',
	entryId: latest(s).entryId,
	...(voters ? { voters: voters.map((v) => s.seat(v)) } : {})
});
const votes = (s: Scenario, ...voters: SeatRef[]) => s.do(record(s, voters));
const warnings = (s: Scenario, ...voters: SeatRef[]) => warned(s.session, s.ctx, record(s, voters));

const base = () =>
	scenario(['cardcounter', 'pianoplayer', 'deputy', 'outlaw', 'apothecary']).nominate(
		'cardcounter',
		'outlaw'
	);

describe('RecordVotes', () => {
	it('records the voters in seat order, and clears them', () => {
		const s = votes(base(), 'deputy', 'cardcounter');
		expect(latest(s).votes).toEqual({
			voters: [s.seat('cardcounter'), s.seat('deputy')],
			needed: 3
		});
		expect(warned(s.session, s.ctx, record(s, ['cardcounter', 'deputy']))).toEqual(['no-change']);
		const cleared = s.do(record(s));
		expect(latest(cleared).votes).toBeUndefined();
		expect(warned(cleared.session, cleared.ctx, record(cleared))).toEqual(['no-change']);
	});

	it('records nobody voting', () => {
		const s = votes(base());
		expect(latest(s).votes).toEqual({ voters: [], needed: 3 });
	});

	it('spends a dead voter’s ghost vote, and gives it back when they are taken off', () => {
		const dead = base().dies('pianoplayer', 'outlaw');
		const s = votes(dead, 'pianoplayer');
		expect(s.game.seats[s.seat('pianoplayer')].ghostVoteUsed).toBe(true);
		expect(latest(s).votes).toEqual({
			voters: [s.seat('pianoplayer')],
			ghostVotes: [s.seat('pianoplayer')],
			needed: 2
		});
		// Re-recorded with the same voter plus another: the vote stays spent once.
		const more = votes(s, 'pianoplayer', 'cardcounter');
		expect(latest(more).votes?.ghostVotes).toEqual([s.seat('pianoplayer')]);
		const off = votes(more, 'cardcounter');
		expect(off.game.seats[s.seat('pianoplayer')].ghostVoteUsed).toBe(false);
		expect(latest(off).votes).toEqual({ voters: [s.seat('cardcounter')], needed: 2 });
	});

	it('gives the ghost votes back when the nomination is removed', () => {
		const s = votes(base().dies('pianoplayer', 'outlaw'), 'pianoplayer');
		const removed = s.do({ type: 'RemoveDayEntry', entryId: latest(s).entryId });
		expect(removed.game.seats[s.seat('pianoplayer')].ghostVoteUsed).toBe(false);
	});

	it('warns on a dead voter with no ghost vote left, and records the vote anyway', () => {
		const s = base()
			.dies('pianoplayer', 'outlaw')
			.do((at) => ({ type: 'SpendGhostVote', seatId: at.seat('pianoplayer') }));
		expect(warnings(s, 'pianoplayer')).toEqual(['no-ghost-vote']);
		const after = votes(s, 'pianoplayer');
		expect(latest(after).votes).toEqual({ voters: [s.seat('pianoplayer')], needed: 2 });
	});

	it('spends no ghost vote for a Ghost Rider killed by the Demon', () => {
		const s = scenario(['ghostrider', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary'])
			.dies('ghostrider', 'outlaw')
			.nominate('cardcounter', 'outlaw');
		expect(warnings(s, 'ghostrider')).toEqual([]);
		const after = votes(s, 'ghostrider');
		expect(after.game.seats[s.seat('ghostrider')].ghostVoteUsed).toBe(false);
	});

	it('warns when the Hired Hand votes without their Master, but not with them', () => {
		const s = scenario(['hiredhand', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary'])
			.reminder('pianoplayer', 'hiredhand', 'Master')
			.nominate('cardcounter', 'outlaw');
		expect(warnings(s, 'hiredhand')).toEqual(['only-votes-with']);
		expect(warnings(s, 'hiredhand', 'pianoplayer')).toEqual([]);
		// A drunk Hired Hand has no ability to limit them.
		expect(warnings(s.poisoned('hiredhand'), 'hiredhand')).toEqual([]);
	});

	it('warns when the Agitator does not vote with 5 or more alive', () => {
		const s = scenario(['agitator', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary']).nominate(
			'cardcounter',
			'outlaw'
		);
		expect(warnings(s, 'cardcounter')).toEqual(['must-vote']);
		expect(warnings(s, 'cardcounter', 'agitator')).toEqual([]);
		expect(warnings(s.dies('pianoplayer', 'outlaw'), 'cardcounter')).toEqual([]);
	});

	it('uses a Panhandler’s vote token, and warns when they have none', () => {
		const s = scenario(['panhandler', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary'])
			.dies('pianoplayer', 'outlaw')
			.nominate('cardcounter', 'outlaw');
		expect(warnings(s, 'panhandler')).toEqual(['no-vote-token']);
		const given = s.do((at) => ({
			type: 'GiveVoteToken',
			from: at.seat('pianoplayer'),
			to: at.seat('panhandler')
		}));
		expect(given.game.seats[s.seat('pianoplayer')].ghostVoteUsed).toBe(true);
		expect(given.game.seats[s.seat('panhandler')].voteTokens).toBe(1);
		const voted = votes(given, 'panhandler');
		expect(voted.game.seats[s.seat('panhandler')].voteTokens).toBeUndefined();
		expect(latest(voted).votes?.tokens).toEqual([s.seat('panhandler')]);
		// Re-recording keeps the token spent once; taking the Panhandler off gives it back.
		const again = votes(voted, 'panhandler', 'cardcounter');
		expect(again.game.seats[s.seat('panhandler')].voteTokens).toBeUndefined();
		const off = votes(again, 'cardcounter');
		expect(off.game.seats[s.seat('panhandler')].voteTokens).toBe(1);
	});
});

describe('GiveVoteToken', () => {
	const s = scenario(['panhandler', 'cardcounter', 'pianoplayer', 'outlaw', 'apothecary']);
	const give = (at: Scenario, from: SeatRef, to: SeatRef): Command => ({
		type: 'GiveVoteToken',
		from: at.seat(from),
		to: at.seat(to)
	});

	it('warns when the giver is alive or has no vote, or the receiver needs no token', () => {
		expect(warned(s.session, s.ctx, give(s, 'cardcounter', 'panhandler'))).toEqual([
			'giver-not-dead'
		]);
		const dead = s.dies('cardcounter', 'outlaw');
		expect(warned(dead.session, dead.ctx, give(dead, 'cardcounter', 'pianoplayer'))).toEqual([
			'needs-no-token'
		]);
		const spent = dead.do(give(dead, 'cardcounter', 'panhandler'));
		expect(warned(spent.session, spent.ctx, give(spent, 'cardcounter', 'panhandler'))).toEqual([
			'no-ghost-vote'
		]);
	});
});
