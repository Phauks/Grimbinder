/**
 * The `voteWeight` and `voter` parts (M9a). The Vote Snatcher,
 * Election Official (/Election Official) and Dunce Hat (/God_of_Ug) change what a vote counts as; the Hired Hand
 * (/Hired Hand), Agitator (/Agitator) and Panhandler (/Panhandler) change who may vote. The `voting` part
 * (M9b) changes voting for the whole table: the Seance Leader (/Seance Leader), Ballot Burner
 * (/Organ_Grinder) and Second Ballot (/Second Ballot).
 */
import { testGameCharacters } from '#lib/core/testing/game-data.ts';
import { describe, expect, it } from 'vitest';
import { parseCharacterRules } from '../character-rules.ts';
import { rulesOf } from '../rules-of.ts';
import { Issues } from '../validate.ts';

const parse = (raw: Record<string, unknown>, reminders?: string[]) => {
	const issues = new Issues();
	return { rules: parseCharacterRules(raw, 'rules', issues, reminders), issues: issues.list };
};

describe('voteWeight', () => {
	it('reads a weight for the carrier of one of its reminders, or for its own player', () => {
		const votesnatcher = { reminder: 'Negative Vote', weight: -1 };
		expect(parse({ voteWeight: votesnatcher }, ['Negative Vote'])).toEqual({
			rules: { voteWeight: votesnatcher },
			issues: []
		});
		expect(parse({ voteWeight: { self: true, weight: 2 } }).rules).toEqual({
			voteWeight: { self: true, weight: 2 }
		});
	});

	it('rejects another character’s reminder, both or neither target, and a weight of 1', () => {
		expect(parse({ voteWeight: { reminder: 'Master', weight: 3 } }, ['3 Votes']).issues).toEqual([
			'rules.voteWeight.reminder: not one of this character’s reminders'
		]);
		expect(parse({ voteWeight: { reminder: 'Hat', self: true, weight: 2 } }).issues).toHaveLength(
			1
		);
		expect(parse({ voteWeight: { weight: 2 } }).issues).toHaveLength(1);
		expect(parse({ voteWeight: { self: true, weight: 1 } }).issues).toHaveLength(1);
		expect(parse({ voteWeight: { self: true, weight: 1.5 } }).issues).toHaveLength(1);
		expect(parse({ voteWeight: { self: false, weight: 2 } }).issues).toHaveLength(1);
		expect(parse({ voteWeight: 3 }).issues).toHaveLength(1);
	});

	it('is in the Vote Snatcher’s, Election Official’s and Dunce Hat’s rules', () => {
		expect(rulesOf('votesnatcher', testGameCharacters())?.voteWeight).toEqual({
			reminder: 'Negative Vote',
			weight: -1
		});
		expect(rulesOf('electionofficial', testGameCharacters())?.voteWeight).toEqual({
			reminder: '3 Votes',
			weight: 3
		});
		expect(rulesOf('duncehat', testGameCharacters())?.voteWeight).toEqual({
			reminder: 'Hat',
			weight: 2
		});
	});
});

describe('voter', () => {
	it('reads only-with, must and needs-a-token', () => {
		expect(parse({ voter: { onlyWith: 'Master' } }, ['Master'])).toEqual({
			rules: { voter: { onlyWith: 'Master' } },
			issues: []
		});
		expect(parse({ voter: { must: true, minAlive: 5 } }).rules).toEqual({
			voter: { must: true, minAlive: 5 }
		});
		expect(parse({ voter: { needsToken: true } }).rules).toEqual({ voter: { needsToken: true } });
	});

	it('rejects an empty rule, minAlive without must, false flags and another’s reminder', () => {
		expect(parse({ voter: {} }).issues).toEqual([
			'rules.voter: expected onlyWith, must or needsToken'
		]);
		expect(parse({ voter: { needsToken: true, minAlive: 5 } }).issues).toEqual([
			'rules.voter.minAlive: only with must'
		]);
		expect(parse({ voter: { must: true, minAlive: 0 } }).issues).toHaveLength(1);
		expect(parse({ voter: { must: false } }).issues).toEqual(['rules.voter.must: expected true']);
		expect(parse({ voter: { onlyWith: 'Hat' } }, ['Master']).issues).toEqual([
			'rules.voter.onlyWith: not one of this character’s reminders'
		]);
		expect(parse({ voter: { mustNot: true, must: true } }).issues).toEqual([
			'rules.voter.mustNot: unknown field'
		]);
	});

	it('is in the Hired Hand’s, Agitator’s and Panhandler’s rules', () => {
		expect(rulesOf('hiredhand', testGameCharacters())?.voter).toEqual({ onlyWith: 'Master' });
		expect(rulesOf('agitator', testGameCharacters())?.voter).toEqual({ must: true, minAlive: 5 });
		expect(rulesOf('panhandler', testGameCharacters())?.voter).toEqual({
			needsToken: true,
			learnsGiver: true
		});
	});
});

describe('voting', () => {
	it('reads who may vote, free ghost votes, no majority, secrecy and regained tokens', () => {
		const seanceleader = { voters: 'self-and-dead', deadNeedNoToken: true, noMajority: true };
		expect(parse({ voting: seanceleader })).toEqual({
			rules: { voting: seanceleader },
			issues: []
		});
		expect(parse({ voting: { secret: true } }).rules).toEqual({ voting: { secret: true } });
		expect(parse({ voting: { deadRegainToken: 'final-day' } }).rules).toEqual({
			voting: { deadRegainToken: 'final-day' }
		});
	});

	it('rejects an empty rule, unknown values, false flags and unknown fields', () => {
		expect(parse({ voting: {} }).issues).toEqual([
			'rules.voting: expected voters, deadNeedNoToken, noMajority, secret or deadRegainToken'
		]);
		expect(parse({ voting: { voters: 'everyone' } }).issues).toEqual([
			'rules.voting.voters: unknown value "everyone"'
		]);
		expect(parse({ voting: { deadRegainToken: 'every-day' } }).issues).toHaveLength(1);
		expect(parse({ voting: { secret: false } }).issues).toEqual([
			'rules.voting.secret: expected true'
		]);
		expect(parse({ voting: { secret: true, open: true } }).issues).toEqual([
			'rules.voting.open: unknown field'
		]);
		expect(parse({ voting: true }).issues).toHaveLength(1);
	});

	it('is in the Seance Leader’s, Ballot Burner’s and Second Ballot’s rules', () => {
		expect(rulesOf('seanceleader', testGameCharacters())?.voting).toEqual({
			voters: 'self-and-dead',
			deadNeedNoToken: true,
			noMajority: true
		});
		expect(rulesOf('ballotburner', testGameCharacters())?.voting).toEqual({ secret: true });
		expect(rulesOf('secondballot', testGameCharacters())?.voting).toEqual({
			deadRegainToken: 'final-day'
		});
	});
});
