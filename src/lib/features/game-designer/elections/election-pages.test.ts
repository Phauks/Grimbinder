import { describe, expect, it } from 'vitest';
import { electionRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { electionPages } from './election-pages.ts';

function pagesOf(id: 'crooked-council' | 'dry-county', players: number) {
	const game = electionRules(id);
	const wins = game.alignments.map((team) => ({ id: team.id, name: team.name, line: 'win on 5' }));
	const pages = electionPages(game, players, wins);
	const steps = (page: string) => pages.find((p) => p.id === page)!.steps;
	return {
		ids: pages.map((p) => p.id),
		steps,
		step: (page: string, id: string) => steps(page).find((s) => s.id === id)!,
		rows: (page: string, id: string) =>
			Object.fromEntries(
				(steps(page).find((s) => s.id === id)?.rows ?? []).map((r) => [r.label, r.value])
			)
	};
}

describe('the pages of How it plays for a game of elections', () => {
	it('come in the order it is played, with cards or quests', () => {
		expect(pagesOf('crooked-council', 7).ids).toEqual([
			'setup',
			'deal',
			'nominate',
			'vote',
			'enact',
			'power',
			'over'
		]);
		expect(pagesOf('dry-county', 7).ids).toEqual([
			'setup',
			'deal',
			'nominate',
			'vote',
			'quest',
			'over'
		]);
	});

	it('the deal says who learns whom at this table size', () => {
		expect(pagesOf('crooked-council', 6).rows('deal', 'learn')).toEqual({
			Outlaw: 'Who is Outlaw or The Kingpin',
			'The Kingpin': 'Who is Outlaw'
		});
		expect(pagesOf('crooked-council', 7).rows('deal', 'learn')['The Kingpin']).toBe(
			'No one, with 7 players'
		);
		expect(pagesOf('dry-county', 7).rows('deal', 'learn')['The Lookout']).toBe('Who is Informants');
	});

	it('nominations and the vote give their limits', () => {
		const council = pagesOf('crooked-council', 8);
		expect(council.rows('nominate', 'limits')).toEqual({
			'The last elected Sheriff': 'Always',
			'The last elected Mayor': 'With more than 5 alive'
		});
		// More than half: a tie fails.
		expect(council.rows('vote', 'vote')['Needed, 8 alive']).toBe('5 votes');
		expect(council.step('vote', 'failed').line).toBe('3 failed votes in a row enact the top card');
		expect(council.step('vote', 'elected').line).toBe('Outlaws win, after 3 Crooked law cards');

		const county = pagesOf('dry-county', 7);
		expect(county.steps('nominate').map((s) => s.id)).toEqual(['leader', 'pick']);
		expect(county.rows('nominate', 'pick')['Delivery 4']).toBe('4 players');
		expect(county.step('vote', 'failed').line).toBe('5 failed votes in a row, and Informants win');
	});

	it('cards, powers and quests are those at this table size', () => {
		const council = pagesOf('crooked-council', 5);
		expect(council.rows('enact', 'deck')).toEqual({ 'Fair law': '6', 'Crooked law': '11' });
		expect(council.steps('power').map((s) => [s.title, s.rows?.[0].value])).toEqual([
			['Read the drafts', 'Crooked law 3'],
			['Run out of town', 'Crooked law 4'],
			['Run out of town', 'Crooked law 5']
		]);
		expect(pagesOf('crooked-council', 9).steps('power')).toHaveLength(5);

		expect(pagesOf('dry-county', 7).rows('quest', 'sinks')['Delivery 4']).toBe('2 Busted');
		expect(pagesOf('dry-county', 6).rows('quest', 'sinks')['Delivery 4']).toBe('1 Busted');
		expect(pagesOf('dry-county', 6).rows('quest', 'play')).toEqual({
			Delivered: 'Anyone on the team',
			Busted: 'Informants'
		});
	});

	it('the end gives each team its ways to win', () => {
		expect(pagesOf('dry-county', 7).step('over', 'informant').line).toBe('Win on 5');
	});
});
