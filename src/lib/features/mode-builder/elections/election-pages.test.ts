import { describe, expect, it } from 'vitest';
import { electionRules } from '#lib/core/elections/rules.ts';
import { electionPages } from './election-pages.ts';

function pagesOf(id: string, players: number) {
	const game = electionRules(id)!;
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
		expect(pagesOf('avalon', 7).ids).toEqual([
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
		expect(pagesOf('avalon', 7).rows('deal', 'learn').Merlin).toBe('Who is Evil');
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

		const avalon = pagesOf('avalon', 7);
		expect(avalon.steps('nominate').map((s) => s.id)).toEqual(['leader', 'pick']);
		expect(avalon.rows('nominate', 'pick')['Quest 4']).toBe('4 players');
		expect(avalon.step('vote', 'failed').line).toBe('5 failed votes in a row, and Evil win');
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

		expect(pagesOf('avalon', 7).rows('quest', 'sinks')['Quest 4']).toBe('2 Fail');
		expect(pagesOf('avalon', 6).rows('quest', 'sinks')['Quest 4']).toBe('1 Fail');
		expect(pagesOf('avalon', 6).rows('quest', 'play')).toEqual({
			Success: 'Anyone on the team',
			Fail: 'Evil'
		});
	});

	it('the end gives each team its ways to win', () => {
		expect(pagesOf('avalon', 7).step('over', 'evil').line).toBe('Win on 5');
	});
});
