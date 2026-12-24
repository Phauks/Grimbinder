import { describe, expect, it } from 'vitest';
import { gamePostMessage, plainWords, type ScheduledGamePost } from './posts.ts';

const START = Date.UTC(2026, 11, 27, 0, 0);
const scheduled: ScheduledGamePost = {
	kind: 'scheduled',
	title: 'Boxing Day social',
	host: 'sam.k',
	group: 'Thursday Game Night',
	at: START,
	going: 5,
	seats: 10,
	games: ['Dry County'],
	inPerson: false,
	state: 'coming',
	link: 'https://example.com/scheduled/abcdefghjk'
};
const open = {
	kind: 'open',
	title: 'Dry County',
	host: 'riley',
	group: 'Thursday Game Night',
	at: START,
	link: 'https://example.com/join/ABCD#pick'
} as const;

describe('a post about a game', () => {
	it('gives an open game its Join button', () => {
		const { embeds, components } = gamePostMessage(open);
		expect(embeds[0]).toMatchObject({ title: 'Dry County', description: '**Open now**' });
		expect(components[0].components[0]).toMatchObject({ label: 'Join', url: open.link });
	});

	it('takes the button off once the game is over', () => {
		const post = gamePostMessage({ ...open, ended: START + 60_000 });
		expect(post.embeds[0].description).toBe('**Over**');
		expect(post.components).toEqual([]);
		expect(JSON.stringify(post)).not.toContain('ABCD');
	});

	it('gives a scheduled game its time in each reader’s own zone, and a count of who is going', () => {
		const { embeds, components } = gamePostMessage(scheduled);
		expect(embeds[0].description).toBe(`**Scheduled for <t:${START / 1000}:F>**`);
		expect(embeds[0].fields.map(({ value }) => value)).toEqual(['sam.k', '5 of 10', 'Dry County']);
		expect(components[0].components[0].url).toBe(scheduled.link);
	});

	it('says a host is needed, and that a game is in person', () => {
		const { embeds } = gamePostMessage({ ...scheduled, host: null, inPerson: true });
		expect(embeds[0].fields[0].value).toBe('Needed');
		expect(embeds[0].description).toContain('In person');
	});

	it('leaves nothing to press on a game that is over or cancelled', () => {
		for (const state of ['over', 'cancelled'] as const) {
			expect(gamePostMessage({ ...scheduled, state }).components).toEqual([]);
		}
	});

	it('writes what people typed as plain words, and mentions nobody', () => {
		const post = gamePostMessage({ ...open, title: '@everyone [free](http://x.example) **now**' });
		expect(post.embeds[0].title).toBe('\\@everyone \\[free\\](http\\://x.example) \\*\\*now\\*\\*');
		expect(post.allowed_mentions).toEqual({ parse: [] });
	});

	it('leaves ordinary names as they are', () => {
		expect(plainWords('One-Night: sam.k (round 2) #3', 99)).toBe('One-Night: sam.k (round 2) #3');
		expect(plainWords('# Big', 99)).toBe('\\# Big');
	});

	it('cuts long words before Discord would refuse them, never through a backslash', () => {
		const cut = plainWords('*'.repeat(300), 256);
		expect(cut.length).toBeLessThanOrEqual(256);
		expect(cut).toMatch(/^(\\\*)+…$/);
		for (const max of [10, 11, 12, 13]) {
			const slashes = plainWords('\\'.repeat(30), max).match(/\\*/)![0];
			expect(slashes.length % 2).toBe(0);
		}
	});
});
