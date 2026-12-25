import { describe, expect, it } from 'vitest';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import { nominationLog, onTheBlock, voteOutcome } from './nomination-log.ts';

const CAST = [
	'cardcounter',
	'pianoplayer',
	'deputy',
	'folkhero',
	'gunfighter',
	'apothecary',
	'outlaw'
];
const vote = (s: Scenario, by: SeatRef, of: SeatRef, voters: SeatRef[]) =>
	s.nominate(by, of).do((g) => ({
		type: 'RecordVotes',
		entryId: g.game.today.entries.at(-1)!.entryId,
		voters: voters.map((v) => g.seat(v))
	}));
const results = (s: Scenario) => nominationLog(s.game.today).map((n) => n.result);

describe('the log of a day’s nominations', () => {
	it('says who nominated whom, who voted, with a ghost vote or not, and the votes needed', () => {
		const s = vote(scenario(CAST).dies('cardcounter', 'outlaw'), 'deputy', 'outlaw', [
			'cardcounter',
			'deputy',
			'folkhero'
		]);
		expect(nominationLog(s.game.today)).toEqual([
			{
				entryId: s.game.today.entries.at(-1)!.entryId,
				nominator: s.seat('deputy'),
				nominee: s.seat('outlaw'),
				votes: {
					voters: [s.seat('cardcounter'), s.seat('deputy'), s.seat('folkhero')],
					ghostVotes: [s.seat('cardcounter')],
					count: 3,
					needed: 3
				},
				result: 'on-the-block'
			}
		]);
	});

	it('knows who is on the block, and who was until the latest vote', () => {
		const block = (g: Scenario) => onTheBlock(nominationLog(g.game.today))?.nominee;
		const latest = (g: Scenario) => {
			const log = nominationLog(g.game.today);
			const { result, before } = voteOutcome(log, log.at(-1)!)!;
			return [result, before?.nominee];
		};
		const four: SeatRef[] = ['cardcounter', 'pianoplayer', 'deputy', 'folkhero'];
		let s = scenario(CAST);
		s = vote(s, 'cardcounter', 'outlaw', four);
		expect([block(s), ...latest(s)]).toEqual([s.seat('outlaw'), 'on-the-block', undefined]);
		s = vote(s, 'pianoplayer', 'deputy', ['cardcounter']);
		expect([block(s), ...latest(s)]).toEqual([s.seat('outlaw'), 'short', s.seat('outlaw')]);
		s = vote(s, 'deputy', 'folkhero', four);
		expect([block(s), ...latest(s)]).toEqual([undefined, 'tied', s.seat('outlaw')]);
		s = vote(s, 'folkhero', 'gunfighter', [...four, 'gunfighter']);
		expect([block(s), ...latest(s)]).toEqual([s.seat('gunfighter'), 'on-the-block', undefined]);
		// Changed later, the first of the day is judged against those after it.
		const log = nominationLog(s.game.today);
		expect(voteOutcome(log, log[1])).toEqual({ result: 'short', before: log[3] });
		expect(voteOutcome(log, { ...log[1], votes: undefined })).toBeUndefined();
		// Executed, nobody is on it any more.
		expect(block(s.execute('gunfighter'))).toBeUndefined();
	});

	it('leaves out who nominated when the Storyteller did', () => {
		const s = scenario(CAST).do((g) => ({ type: 'Nominate', nominee: g.seat('outlaw') }));
		const [entry] = nominationLog(s.game.today);
		expect(entry.nominee).toBe(s.seat('outlaw'));
		expect(entry).not.toHaveProperty('nominator');
	});

	it('follows the block: too few, on it, passed by more, and tied', () => {
		// Rules Explanation: a later nominee needs more votes
		// than the one on the block; a tie leaves nobody there.
		const four: SeatRef[] = ['cardcounter', 'pianoplayer', 'deputy', 'folkhero'];
		let s = vote(scenario(CAST), 'cardcounter', 'folkhero', ['cardcounter']);
		s = vote(s, 'pianoplayer', 'deputy', four);
		expect(results(s)).toEqual(['short', 'on-the-block']);
		s = vote(s, 'deputy', 'outlaw', [...four, 'gunfighter']);
		expect(results(s)).toEqual(['short', 'passed', 'on-the-block']);
		expect(results(vote(s, 'gunfighter', 'cardcounter', four))).toEqual([
			'short',
			'passed',
			'on-the-block',
			'short'
		]);
		expect(results(vote(s, 'gunfighter', 'cardcounter', [...four, 'outlaw']))).toEqual([
			'short',
			'passed',
			'passed',
			'tied'
		]);
		const executed = s.do((g) => ({ type: 'Execute', seatId: g.seat('outlaw') }));
		expect(results(executed).at(-1)).toBe('executed');
	});

	it('keeps a day’s votes needed after players die', () => {
		const s = vote(scenario(CAST), 'cardcounter', 'folkhero', [
			'cardcounter',
			'deputy',
			'outlaw',
			'pianoplayer'
		]);
		const later = s.dies('deputy', 'outlaw').dies('pianoplayer', 'outlaw');
		expect(nominationLog(later.game.today)[0].votes?.needed).toBe(4);
	});

	it('shows a nomination nobody has counted', () => {
		const s = scenario(CAST).nominate('cardcounter', 'folkhero');
		expect(nominationLog(s.game.today)[0].votes).toBeUndefined();
		const executed = s.do((g) => ({ type: 'Execute', seatId: g.seat('folkhero') }));
		expect(results(executed)).toEqual(['executed']);
	});

	it('keeps the votes needed when a vote is corrected after the execution', () => {
		// Seven alive need 4; six would need 3.
		const four: SeatRef[] = ['cardcounter', 'pianoplayer', 'deputy', 'folkhero'];
		const s = vote(scenario(CAST), 'cardcounter', 'outlaw', four).do((g) => ({
			type: 'Execute',
			seatId: g.seat('apothecary')
		}));
		const later = s.do((g) => ({
			type: 'RecordVotes',
			entryId: g.game.today.entries[0].entryId,
			voters: [...four, 'gunfighter'].map((v) => g.seat(v))
		}));
		expect(nominationLog(later.game.today)[0].votes).toMatchObject({ count: 5, needed: 4 });
	});

	it('lists a nomination of the Storyteller, and their execution', () => {
		const s = scenario([...CAST, 'sceptic']).do((g) => ({
			type: 'NominateStoryteller',
			nominator: g.seat('cardcounter')
		}));
		expect(nominationLog(s.game.today)).toEqual([
			{ entryId: s.game.today.entries.at(-1)!.entryId, nominator: s.seat('cardcounter') }
		]);
		expect(results(s.do({ type: 'ExecuteStoryteller' }))).toEqual(['executed']);
	});
});
