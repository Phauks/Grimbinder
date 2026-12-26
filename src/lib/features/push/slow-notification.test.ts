import { expect, it } from 'vitest';
import { SLOW_NEWS, type SlowNews } from '#lib/core/sync/slow-news.ts';
import { slowNotification } from './slow-notification.ts';

it('has words for every kind of news, and opens the game it is about', () => {
	for (const news of SLOW_NEWS) {
		const { title, options } = slowNotification({ type: 'slow-game', news, code: '123456' })!;
		expect(title).toBeTruthy();
		expect(options.body).toBeTruthy();
		expect(options.data).toEqual({ open: '/join/123456' });
	}
});

it('says who wrote, and has no words of theirs to show', () => {
	const { title } = slowNotification({ type: 'slow-game', news: 'wrote', by: '$& Ana' })!;
	expect(title).toBe('$& Ana wrote to you');
});

it('shows nothing of its own for news it doesn’t know', () => {
	expect(slowNotification({ type: 'slow-game', news: 'later' as SlowNews })).toBeUndefined();
});
