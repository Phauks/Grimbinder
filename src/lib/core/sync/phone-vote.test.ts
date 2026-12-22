import { describe, expect, it } from 'vitest';
import { scenario, type Scenario, type SeatRef } from '#lib/core/testing/scenario.ts';
import { phoneVote } from './phone-vote.ts';
import { publicProjection } from './public-projection.ts';

const vote = (s: Scenario, nominee: SeatRef, game = s.game) => {
	const traveller = (id: string) => s.characters.get(id)?.type === 'traveller';
	const { seats } = publicProjection(game, traveller, undefined, undefined, s.characters);
	return phoneVote(game, seats, s.seat(nominee), s.characters)!;
};
const seats = (s: Scenario, ...who: SeatRef[]) => who.map((w) => s.seat(w));

describe('opening a vote on players’ phones', () => {
	const cast = ['chef', 'empath', 'monk', 'saint', 'imp'];

	it('counts one at a time round the table, ending with the nominated player', () => {
		const s = scenario(cast).nominate('chef', 'monk');
		expect(vote(s, 'monk')).toEqual({
			counting: 'sequence',
			order: seats(s, 'saint', 'imp', 'chef', 'empath', 'monk'),
			barred: [],
			needed: 3,
			secret: false
		});
	});

	it('bars a dead player whose vote is spent, not one who still has it', () => {
		const s = scenario(cast)
			.dies('chef', 'imp')
			.dies('empath', 'imp')
			.do((g) => ({ type: 'SpendGhostVote', seatId: g.seat('chef') }));
		expect(vote(s, 'imp').barred).toEqual(seats(s, 'chef'));
	});

	it('asks a later nominee for more votes than the most so far, once that was enough', () => {
		const first = scenario(cast).nominate('chef', 'monk');
		const voted = (...who: SeatRef[]) =>
			first.do((g) => ({
				type: 'RecordVotes',
				entryId: g.game.today.entries.at(-1)!.entryId,
				voters: who.map((w) => g.seat(w))
			}));
		expect(vote(voted('chef', 'empath'), 'imp').needed).toBe(3);
		expect(vote(voted('chef', 'empath', 'saint'), 'imp').needed).toBe(4);
	});

	it('follows the Voudon the town knows, whether or not its ability works', () => {
		const s = scenario(['voudon', 'chef', 'empath', 'monk', 'saint', 'imp']).dies('chef', 'imp');
		for (const game of [s, s.poisoned('voudon')]) {
			expect(vote(game, 'imp')).toMatchObject({
				needed: 1,
				barred: seats(s, 'empath', 'monk', 'saint', 'imp')
			});
		}
	});

	it('keeps an Organ Grinder’s votes secret', () => {
		expect(vote(scenario(['organgrinder', ...cast]), 'imp').secret).toBe(true);
	});

	it('counts every hand together in a game that votes at once, where the dead have none', () => {
		const s = scenario(cast).dies('chef', 'imp');
		const game = {
			...s.game,
			script: { ...s.game.script, meta: { name: 'Classic', ruleset: 'werewolf' } }
		};
		expect(vote(s, 'imp', game)).toMatchObject({
			counting: 'together',
			barred: seats(s, 'chef'),
			needed: 3
		});
	});
});
