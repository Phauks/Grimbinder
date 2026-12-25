import { describe, expect, it } from 'vitest';
import { nightRules } from '#lib/core/one-night/rules.ts';
import { nightPages } from './night-pages.ts';

function pagesOf(id: string, players: number) {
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
		expect(pagesOf('one-night', 5).ids).toEqual(order);
		expect(pagesOf('cheese-thief', 5).ids).toEqual(order);
	});

	it('setting up chooses the cards, or offers the roles that may join', () => {
		expect(pagesOf('one-night', 5).step('setup', 'cards')?.title).toBe('Choose 8 cards');
		const cheese = pagesOf('cheese-thief', 5);
		expect(cheese.step('setup', 'cards')).toBeUndefined();
		const mouse = cheese.step('setup', 'add-fallmouse');
		expect(mouse?.title).toBe('Add the Fall Mouse');
		expect(mouse?.line).toBe('In place of one Sleepyhead, from 6 players');
	});

	it('a night of cards is its roles in the order they wake, and what each finds out', () => {
		const game = pagesOf('one-night', 5);
		expect(game.steps('night').map((s) => s.title)).toEqual([
			'Doppelgänger',
			'Werewolf',
			'Minion',
			'Mason',
			'Seer',
			'Robber',
			'Troublemaker',
			'Drunk',
			'Insomniac'
		]);
		const learns = game.rows('learn', 'learns');
		expect(learns.Werewolf).toBe('Who is Werewolf. Alone, 1 in the centre');
		expect(learns.Robber).toBe('The card it took');
		// They swap without looking.
		expect(learns).not.toHaveProperty('Drunk');
		expect(learns).not.toHaveProperty('Troublemaker');
	});

	it('a night of dice changes with the table size', () => {
		const four = pagesOf('cheese-thief', 4);
		expect(four.step('deal', 'dice')?.title).toBe('Roll two dice each');
		// No one peeks with two dice each, and the thief gains no one.
		expect(four.steps('night').map((s) => s.id)).toEqual(['hours', 'takes']);

		const five = pagesOf('cheese-thief', 5);
		expect(five.rows('deal', 'roles')).toEqual({ 'Cheese Thief': '1', Sleepyheads: '4' });
		expect(five.step('night', 'followers')?.title).toBe('Cheese Thief gains 1 Follower');
		expect(five.rows('night', 'followers')).toEqual({ Who: 'Players who saw it taken' });
		expect(five.rows('learn', 'learns').Follower).toBe('Who is Cheese Thief');

		expect(pagesOf('cheese-thief', 7).rows('learn', 'learns').Followers).toBe('Each other');
		expect(pagesOf('cheese-thief', 8).rows('learn', 'learns').Followers).toBe(
			'Who is Cheese Thief. Each other'
		);
	});

	it('the day gives the votes needed, and who takes another with them', () => {
		const game = pagesOf('one-night', 5);
		expect(game.rows('day', 'out')).toEqual({ 'At least': '2 votes' });
		expect(game.step('day', 'takes-hunter')?.title).toBe('Hunter takes one more');
		expect(
			pagesOf('cheese-thief', 5)
				.steps('day')
				.map((s) => s.id)
		).toEqual(['talk', 'vote', 'out']);
		expect(game.step('over', 'a')?.line).toBe('Win on 5');
	});
});
