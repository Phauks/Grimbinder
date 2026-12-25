import { describe, expect, it } from 'vitest';
import { gameEvent } from './event.ts';
import { elsewhereAnswer, gamesAnswer } from './games-list.ts';
import type { OpenGamePost, ScheduledGamePost } from './posts.ts';

const at = Date.UTC(2026, 11, 26, 20);
const scheduled: ScheduledGamePost = {
	kind: 'scheduled',
	title: 'Boxing Day social',
	host: 'sam.k',
	group: 'Thursday Game Night',
	at,
	going: 5,
	seats: 10,
	games: ['Dry County'],
	inPerson: false,
	state: 'coming',
	link: 'https://example.com/scheduled/abc'
};
const open: OpenGamePost = {
	kind: 'open',
	title: 'Dry County',
	host: 'riley_tells',
	group: 'Thursday Game Night',
	at,
	link: 'https://example.com/join/ABCD#pick'
};

describe('a scheduled game in the server’s Events', () => {
	it('says who hosts, what and where to look, and lasts as long as the app keeps it', () => {
		expect(gameEvent(scheduled)).toEqual({
			name: 'Boxing Day social',
			description: 'Host: sam.k. Dry County, online, 10 seats.',
			scheduled_start_time: '2026-12-26T20:00:00.000Z',
			scheduled_end_time: '2026-12-27T02:00:00.000Z',
			privacy_level: 2,
			entity_type: 3,
			entity_metadata: { location: 'https://example.com/scheduled/abc' }
		});
	});

	it('fits Discord’s limits, and says when a host is needed', () => {
		const event = gameEvent({
			...scheduled,
			title: 'x'.repeat(300),
			host: null,
			games: Array.from({ length: 200 }, () => 'A long game name'),
			inPerson: true
		});
		expect(event.name).toHaveLength(100);
		expect(event.description.length).toBeLessThanOrEqual(1000);
		expect(event.description).toMatch(/^Needs a host\. /);
	});
});

describe('the answer to /games', () => {
	it('lists open games, then the ones coming up, soonest first, to whoever asked', () => {
		const later = { ...scheduled, title: 'Weekly game', at: at + 5 * 86_400_000 };
		const { embeds, flags } = gamesAnswer([open], [later, scheduled]);
		expect(flags).toBe(64);
		expect(embeds[0].description.split('\n')).toEqual([
			'**Open now**',
			'[Dry County](https://example.com/join/ABCD#pick) riley\\_tells',
			'',
			'**Coming up**',
			`[Boxing Day social](https://example.com/scheduled/abc) <t:${at / 1000}:R>`,
			`[Weekly game](https://example.com/scheduled/abc) <t:${later.at / 1000}:R>`
		]);
	});

	it('says None, and stays within what Discord takes', () => {
		expect(gamesAnswer([], []).embeds[0].description).toBe(
			'**Open now**\nNone\n\n**Coming up**\nNone'
		);
		const many = Array.from({ length: 40 }, () => ({ ...scheduled, title: '['.repeat(200) }));
		const { description } = gamesAnswer([], many).embeds[0];
		expect(description).toContain('and 30 more');
		expect(description.length).toBeLessThan(4096);
	});

	it('only points to the channel from anywhere else', () => {
		expect(elsewhereAnswer(['1', '1', '2']).embeds[0].description).toBe(
			'Type this in <#1> or <#2> to see the games.'
		);
		expect(elsewhereAnswer([]).embeds[0].description).toContain('No group posts its games');
	});
});
