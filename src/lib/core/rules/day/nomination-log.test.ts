import { describe, expect, it } from 'vitest';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import { nominationLog } from './nomination-log.ts';

const CAST = ['chef', 'empath', 'monk', 'saint', 'slayer', 'poisoner', 'imp'];
const vote = (s: Scenario, by: SeatRef, of: SeatRef, voters: SeatRef[]) =>
	s.nominate(by, of).do((g) => ({
		type: 'RecordVotes',
		entryId: g.game.today.entries.at(-1)!.entryId,
		voters: voters.map((v) => g.seat(v))
	}));
const results = (s: Scenario) => nominationLog(s.game.today).map((n) => n.result);

describe('the log of a day’s nominations', () => {
	it('says who nominated whom, who voted, with a ghost vote or not, and the votes needed', () => {
		const s = vote(scenario(CAST).dies('chef', 'imp'), 'monk', 'imp', ['chef', 'monk', 'saint']);
		expect(nominationLog(s.game.today)).toEqual([
			{
				entryId: s.game.today.entries.at(-1)!.entryId,
				nominator: s.seat('monk'),
				nominee: s.seat('imp'),
				votes: {
					voters: [s.seat('chef'), s.seat('monk'), s.seat('saint')],
					ghostVotes: [s.seat('chef')],
					count: 3,
					needed: 3
				},
				result: 'on-the-block'
			}
		]);
	});

	it('leaves out who nominated when the Storyteller did', () => {
		const s = scenario(CAST).do((g) => ({ type: 'Nominate', nominee: g.seat('imp') }));
		const [entry] = nominationLog(s.game.today);
		expect(entry.nominee).toBe(s.seat('imp'));
		expect(entry).not.toHaveProperty('nominator');
	});

	it('follows the block: too few, on it, passed by more, and tied', () => {
		// https://wiki.bloodontheclocktower.com/Rules_Explanation: a later nominee needs more votes
		// than the one on the block; a tie leaves nobody there.
		const four: SeatRef[] = ['chef', 'empath', 'monk', 'saint'];
		let s = vote(scenario(CAST), 'chef', 'saint', ['chef']);
		s = vote(s, 'empath', 'monk', four);
		expect(results(s)).toEqual(['short', 'on-the-block']);
		s = vote(s, 'monk', 'imp', [...four, 'slayer']);
		expect(results(s)).toEqual(['short', 'passed', 'on-the-block']);
		expect(results(vote(s, 'slayer', 'chef', four))).toEqual([
			'short',
			'passed',
			'on-the-block',
			'short'
		]);
		expect(results(vote(s, 'slayer', 'chef', [...four, 'imp']))).toEqual([
			'short',
			'passed',
			'passed',
			'tied'
		]);
		const executed = s.do((g) => ({ type: 'Execute', seatId: g.seat('imp') }));
		expect(results(executed).at(-1)).toBe('executed');
	});

	it('keeps a day’s votes needed after players die', () => {
		const s = vote(scenario(CAST), 'chef', 'saint', ['chef', 'monk', 'imp', 'empath']);
		const later = s.dies('monk', 'imp').dies('empath', 'imp');
		expect(nominationLog(later.game.today)[0].votes?.needed).toBe(4);
	});

	it('shows a nomination nobody has counted', () => {
		const s = scenario(CAST).nominate('chef', 'saint');
		expect(nominationLog(s.game.today)[0].votes).toBeUndefined();
		const executed = s.do((g) => ({ type: 'Execute', seatId: g.seat('saint') }));
		expect(results(executed)).toEqual(['executed']);
	});

	it('keeps the votes needed when a vote is corrected after the execution', () => {
		// Seven alive need 4; six would need 3.
		const four: SeatRef[] = ['chef', 'empath', 'monk', 'saint'];
		const s = vote(scenario(CAST), 'chef', 'imp', four).do((g) => ({
			type: 'Execute',
			seatId: g.seat('poisoner')
		}));
		const later = s.do((g) => ({
			type: 'RecordVotes',
			entryId: g.game.today.entries[0].entryId,
			voters: [...four, 'slayer'].map((v) => g.seat(v))
		}));
		expect(nominationLog(later.game.today)[0].votes).toMatchObject({ count: 5, needed: 4 });
	});

	it('lists a nomination of the Storyteller, and their execution', () => {
		const s = scenario([...CAST, 'atheist']).do((g) => ({
			type: 'NominateStoryteller',
			nominator: g.seat('chef')
		}));
		expect(nominationLog(s.game.today)).toEqual([
			{ entryId: s.game.today.entries.at(-1)!.entryId, nominator: s.seat('chef') }
		]);
		expect(results(s.do({ type: 'ExecuteStoryteller' }))).toEqual(['executed']);
	});
});
