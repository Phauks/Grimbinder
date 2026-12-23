import { nightRules } from '#lib/core/testing/games/game-files.test-support.ts';
import { describe, expect, it } from 'vitest';
import { nightPages } from './night-pages.ts';

function pagesOf(id: Parameters<typeof nightRules>[0], players: number) {
	const pages = nightPages(nightRules(id), players, [{ id: 'a', name: 'A', line: 'win on 5' }]);
	const steps = (page: string) => pages.find((p) => p.id === page)!.steps;
	const step = (page: string, of: string) => steps(page).find((s) => s.id === of);
	return {
		ids: pages.map((p) => p.id),
		steps,
		step,
		rows: (page: string, of: string) =>
			Object.fromEntries((step(page, of)?.rows ?? []).map((r) => [r.label, r.value]))
	};
}

describe('the pages of How it plays for a one night game', () => {
	it('come in the order it is played', () => {
		const order = ['setup', 'deal', 'night', 'learn', 'day', 'over'];
		expect(pagesOf('before-sunup', 5).ids).toEqual(order);
		expect(pagesOf('pie-thief', 5).ids).toEqual(order);
	});

	it('setting up chooses the cards, or offers the roles that may join', () => {
		expect(pagesOf('before-sunup', 5).step('setup', 'cards')?.title).toBe('Choose 8 cards');
		const cheese = pagesOf('pie-thief', 5);
		expect(cheese.step('setup', 'cards')).toBeUndefined();
		const mouse = cheese.step('setup', 'add-patsy');
		expect(mouse?.title).toBe('Add the Patsy');
		expect(mouse?.line).toBe('In place of one Farmhand, from 6 players');
	});

	it('a night of cards is its roles in the order they wake, and what each finds out', () => {
		const game = pagesOf('before-sunup', 5);
		expect(game.steps('night').map((s) => s.title)).toEqual([
			'Copycat',
			'Outlaw',
			'Accomplice',
			'Old Partner',
			'Tracker',
			'Pickpocket',
			'Card Sharp',
			'Barfly',
			'Night Owl'
		]);
		const learns = game.rows('learn', 'learns');
		expect(learns.Outlaw).toBe('Who is Outlaw. Alone, 1 in the centre');
		expect(learns.Pickpocket).toBe('The card it took');
		// They swap without looking.
		expect(learns).not.toHaveProperty('Barfly');
		expect(learns).not.toHaveProperty('Card Sharp');
	});

	it('a night of dice changes with the table size', () => {
		const four = pagesOf('pie-thief', 4);
		expect(four.step('deal', 'dice')?.title).toBe('Roll two dice each');
		// No one peeks with two dice each, and the thief gains no one.
		expect(four.steps('night').map((s) => s.id)).toEqual(['hours', 'takes']);

		const five = pagesOf('pie-thief', 5);
		expect(five.rows('deal', 'roles')).toEqual({ 'Pie Thief': '1', Farmhands: '4' });
		expect(five.step('night', 'followers')?.title).toBe('Pie Thief gains 1 Follower');
		expect(five.rows('night', 'followers')).toEqual({ Who: 'Players who saw it taken' });
		expect(five.rows('learn', 'learns').Follower).toBe('Who is Pie Thief');

		expect(pagesOf('pie-thief', 7).rows('learn', 'learns').Followers).toBe('Each other');
		expect(pagesOf('pie-thief', 8).rows('learn', 'learns').Followers).toBe(
			'Who is Pie Thief. Each other'
		);
	});

	it('the day gives the votes needed, and who takes another with them', () => {
		const game = pagesOf('before-sunup', 5);
		expect(game.rows('day', 'out')).toEqual({ 'At least': '2 votes' });
		expect(game.step('day', 'takes-hunter')?.title).toBe('Quick Draw takes one more');
		expect(
			pagesOf('pie-thief', 5)
				.steps('day')
				.map((s) => s.id)
		).toEqual(['talk', 'vote', 'out']);
		expect(game.step('over', 'a')?.line).toBe('Win on 5');
	});
});
