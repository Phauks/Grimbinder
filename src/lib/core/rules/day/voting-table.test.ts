/**
 * Voting rules for the whole table (M9b), from the `voting` part:
 * - Seance Leader: Seance Leader (only the Seance Leader and the dead vote,
 *   ghost votes are not spent, the most votes wins with no majority needed);
 * - Ballot Burner: Ballot Burner (secret votes, open
 *   while it chooses to be drunk);
 * - Second Ballot: Second Ballot (the dead regain their vote
 *   token on the final day).
 */
import { describe, expect, it } from 'vitest';
import type { Command } from '#lib/core/engine/index.ts';
import { warned } from '#lib/core/model/fixtures.test-support.ts';
import type { DayEntry } from '#lib/core/model/types.ts';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import { voteHints } from './vote-weights.ts';
import { blockThreshold, ghostVotesLeft, townCounts, votesWithoutToken } from './voting.ts';
import {
	deadVoteFree,
	ghostVotesRestored,
	mayVote,
	mostVotesWins,
	tableVoting,
	townVoting,
	votesSecret
} from './voting-table.ts';

type Nomination = Extract<DayEntry, { kind: 'nomination' }>;

const latest = (s: Scenario) =>
	s.game.today.entries.findLast((e): e is Nomination => e.kind === 'nomination')!;
const record = (s: Scenario, voters: SeatRef[]): Command => ({
	type: 'RecordVotes',
	entryId: latest(s).entryId,
	voters: voters.map((v) => s.seat(v))
});
const warnings = (s: Scenario, ...voters: SeatRef[]) => warned(s.session, s.ctx, record(s, voters));
const hint = (s: Scenario, ref: SeatRef) =>
	voteHints(s.game, s.characters).find((h) => h.seatId === s.seat(ref))!;

describe('Seance Leader', () => {
	const cast = [
		'seanceleader',
		'cardcounter',
		'pianoplayer',
		'deputy',
		'agitator',
		'ghostrider',
		'outlaw',
		'apothecary'
	];
	const withDead = () => scenario(cast).dies('cardcounter', 'outlaw').dies('pianoplayer', 'outlaw');

	it('needs one vote and no majority while the Seance Leader’s ability works', () => {
		const s = withDead();
		expect(mostVotesWins(s.game, s.characters)).toBe('seanceleader');
		expect(blockThreshold(s.game, s.characters)).toEqual({
			alive: 6,
			needed: 1,
			mostVotes: 'seanceleader'
		});
	});

	it('lets only the Seance Leader and the dead vote', () => {
		const s = withDead();
		expect(mayVote(s.game, s.seat('seanceleader'), s.characters)).toEqual({ ok: true });
		expect(mayVote(s.game, s.seat('cardcounter'), s.characters)).toEqual({ ok: true });
		expect(mayVote(s.game, s.seat('deputy'), s.characters)).toEqual({
			ok: false,
			by: 'seanceleader'
		});
		expect(hint(s, 'deputy').mayNotVote).toEqual({ characterId: 'seanceleader' });
		expect(hint(s, 'seanceleader').mayNotVote).toBeUndefined();
	});

	it('warns on a living voter other than the Seance Leader, and spends no ghost vote', () => {
		const s = withDead().nominate('deputy', 'outlaw');
		expect(warnings(s, 'seanceleader', 'cardcounter', 'pianoplayer')).toEqual([]);
		expect(warnings(s, 'deputy')).toEqual(['may-not-vote']);
		const voted = s.do(record(s, ['cardcounter']));
		expect(voted.game.seats[s.seat('cardcounter')].ghostVoteUsed).toBe(false);
		expect(latest(voted).votes).toEqual({ voters: [s.seat('cardcounter')], needed: 1 });
		// Dead players may vote on every nomination that day.
		const again = voted.nominate('deputy', 'apothecary');
		expect(warnings(again, 'cardcounter')).toEqual([]);
	});

	it('does not warn that a living Agitator failed to vote, since they may not', () => {
		const s = withDead().nominate('deputy', 'outlaw');
		expect(warnings(s, 'cardcounter')).toEqual([]);
		expect(hint(s, 'agitator').mustVote).toBeUndefined();
	});

	it('gives every dead player a free vote, even one already spent', () => {
		const spent = scenario(cast)
			.dies('cardcounter', 'outlaw')
			.do((s) => ({ type: 'SpendGhostVote', seatId: s.seat('cardcounter') }))
			.dies('pianoplayer', 'outlaw');
		expect(deadVoteFree(spent.game, spent.characters)).toBe(true);
		expect(votesWithoutToken(spent.game, spent.seat('cardcounter'), spent.characters)).toBe(1);
		expect(votesWithoutToken(spent.game, spent.seat('deputy'), spent.characters)).toBeUndefined();
		expect(hint(spent, 'cardcounter').ghostVote).toBe('free');
		expect(ghostVotesLeft(spent.game, spent.characters)).toBe(2);
	});

	it('leaves a Ghost Rider killed by the Demon her two votes', () => {
		const s = withDead().dies('ghostrider', 'outlaw');
		expect(votesWithoutToken(s.game, s.seat('ghostrider'), s.characters)).toBe(2);
	});

	it('stops once the Seance Leader is dead or poisoned: the living vote and need a majority', () => {
		for (const s of [withDead().dies('seanceleader'), withDead().poisoned('seanceleader')]) {
			expect(tableVoting(s.game, s.characters)).toEqual([]);
			expect(blockThreshold(s.game, s.characters).mostVotes).toBeUndefined();
			expect(mayVote(s.game, s.seat('deputy'), s.characters)).toEqual({ ok: true });
			expect(hint(s, 'cardcounter').ghostVote).toBe('unused');
		}
	});
});

describe('Ballot Burner', () => {
	const cast = ['ballotburner', 'cardcounter', 'pianoplayer', 'deputy', 'outlaw'];

	it('makes votes secret while sober and alive', () => {
		const s = scenario(cast);
		expect(votesSecret(s.game, s.characters)).toBe(true);
		expect(tableVoting(s.game, s.characters)).toEqual([
			{ characterId: 'ballotburner', seatId: s.seat('ballotburner'), rule: { secret: true } }
		]);
	});

	it('leaves votes open the day it chose to be drunk, and once it is dead', () => {
		const drunk = scenario(cast).reminder('ballotburner', 'ballotburner', 'Drunk');
		expect(votesSecret(drunk.game, drunk.characters)).toBe(false);
		const dead = scenario(cast).dies('ballotburner');
		expect(votesSecret(dead.game, dead.characters)).toBe(false);
	});

	it('changes nothing else: the usual majority, and ghost votes are spent', () => {
		const s = scenario(cast).dies('cardcounter', 'outlaw').nominate('deputy', 'outlaw');
		expect(blockThreshold(s.game, s.characters)).toEqual({ alive: 4, needed: 2 });
		const voted = s.do(record(s, ['cardcounter']));
		expect(voted.game.seats[s.seat('cardcounter')].ghostVoteUsed).toBe(true);
	});

	it('keeps a vote secret once it is dead, and marks no open vote', () => {
		const s = scenario(cast).nominate('deputy', 'outlaw');
		const voted = s.do(record(s, ['cardcounter']));
		expect(latest(voted).votes?.secret).toBe(true);
		const corrected = voted.dies('ballotburner', 'outlaw');
		expect(latest(corrected.do(record(corrected, ['cardcounter', 'deputy']))).votes?.secret).toBe(
			true
		);
		const open = scenario(['cardcounter', 'pianoplayer', 'deputy', 'outlaw']).nominate(
			'deputy',
			'outlaw'
		);
		expect(latest(open.do(record(open, ['cardcounter']))).votes).not.toHaveProperty('secret');
	});

	it('is secret when the Storyteller holds its ability (the Quack’s Minion)', () => {
		const s = scenario(['cardcounter', 'pianoplayer', 'outlaw']);
		const game = { ...s.game, storytellerAbilities: [{ characterId: 'ballotburner', via: 'x' }] };
		expect(votesSecret(game, s.characters)).toBe(true);
	});
});

describe('Second Ballot', () => {
	const cast = ['cardcounter', 'pianoplayer', 'deputy', 'sheriff', 'outlaw'];

	it('gives every dead player who spent their vote token it back on the final day', () => {
		const s = scenario(cast)
			.rule('secondballot')
			.dies('cardcounter', 'outlaw')
			.dies('pianoplayer', 'outlaw')
			.do((at) => ({ type: 'SpendGhostVote', seatId: at.seat('cardcounter') }));
		expect(ghostVotesRestored(s.game, s.characters, true)).toEqual([s.seat('cardcounter')]);
		// Not before the final day, which the Storyteller calls.
		expect(ghostVotesRestored(s.game, s.characters, false)).toEqual([]);
	});

	it('does nothing while the Second Ballot is not in play', () => {
		const s = scenario(cast)
			.dies('cardcounter', 'outlaw')
			.do((at) => ({ type: 'SpendGhostVote', seatId: at.seat('cardcounter') }));
		expect(ghostVotesRestored(s.game, s.characters, true)).toEqual([]);
	});
});

describe('townVoting and townCounts', () => {
	it('counts the Seance Leader’s rules from the Travellers the town knows', () => {
		const s = scenario(['cardcounter']);
		const seats = [
			{ dead: false, traveller: 'seanceleader' },
			{ dead: false },
			{ dead: false },
			{ dead: true, ghostVote: 'used' as const },
			{ dead: true, ghostVote: 'unused' as const }
		];
		const table = townVoting(seats, s.characters);
		expect(table).toEqual({ noMajority: true, deadNeedNoToken: true });
		expect(townCounts(seats, table)).toMatchObject({ alive: 3, needed: 1, ghostVotes: 2 });
		expect(townCounts(seats)).toMatchObject({ alive: 3, needed: 2, ghostVotes: 1 });
		// A dead Seance Leader has no ability.
		const exiled = townVoting([{ dead: true, traveller: 'seanceleader' }], s.characters);
		expect(exiled).toEqual({});
	});
});
