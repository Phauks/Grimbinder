import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { roomLinkPreview, scheduledLinkPreview, withLinkPreview } from './link-preview.ts';

const page = readFileSync('src/app.html', 'utf8');
const game = {
	name: 'Werewolf night',
	at: Date.UTC(2027, 0, 8, 0, 0),
	seats: 12,
	location: 'online' as const
};

describe('a link preview', () => {
	it("names a room's game once it has one", () => {
		expect(roomLinkPreview('482913', 'Mafia')).toEqual({
			title: 'Join a game of Mafia',
			description: 'Room 482 913'
		});
		expect(roomLinkPreview('482913', undefined).title).toBe('Join a game');
	});

	it("gives a scheduled game's start in the poster's time zone, and says which", () => {
		const text = (zone?: string) =>
			scheduledLinkPreview({ ...game, zone }, ['Mafia']).description.replace(/\s/g, ' ');
		expect(text('America/New_York')).toBe('Thu, January 7 at 7:00 PM ET Mafia, online, 12 seats');
		expect(text()).toBe('Fri, January 8 at 12:00 AM UTC Mafia, online, 12 seats');
	});

	it("takes the place of the app's own on its page, whatever is written in it", () => {
		const title = `"><script>alert(1)</script> $& $1`;
		const html = withLinkPreview(page, { title, description: 'A & B' });
		expect(html).toContain(
			'<meta property="og:title" content="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; $&amp; $1"'
		);
		expect(html).toMatch(/property="og:description"\s+content="A &amp; B"/);
		const rest = (text: string) => text.replace(/og:(title|description)"\s+content="[^"]*"/g, '');
		expect(rest(html)).toBe(rest(page));
	});
});
