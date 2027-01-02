import { describe, expect, it } from 'vitest';
import { openGamesFeed } from './open-games-feed.ts';
import type { PublicGame } from './public-games.ts';

const site = 'https://app.test';
const words = { title: 'Open public games', tag: (tag: string) => `tag:${tag}` };

const game = (over: Partial<PublicGame> = {}): PublicGame => ({
	code: '123456',
	listing: {
		name: 'Friday night',
		description: 'Relaxed, we explain as we go.',
		tags: ['recorded'],
		players: 'new',
		language: 'de',
		talk: 'video',
		startsAt: Date.UTC(2026, 11, 26, 20),
		rules: { text: 'Be kind', at: 1 }
	},
	game: { id: 'botc', name: 'Clocktower', host: 'Storyteller' },
	script: 'Friday Mix',
	host: 'nightowl',
	hostRating: { rating: 4.5, players: 9 },
	hostLinks: [],
	seats: ['Ada Lovelace', null, 'Grace', null],
	country: 'DE',
	needs: [],
	own: [],
	...over
});

describe('the open games feed', () => {
	it('leaves out a Room whose game is not chosen yet', () => {
		const { game: _none, ...waiting } = game({ code: '654321' });
		void _none;
		const feed = openGamesFeed([waiting, game()], site, 0, words);
		expect(feed.numberOfItems).toBe(1);
		expect(feed.itemListElement).toHaveLength(1);
	});

	it('names each game as a schema.org Event other sites can read', () => {
		const feed = openGamesFeed([game()], site, Date.UTC(2026, 11, 25, 13), words);
		expect(feed).toMatchObject({
			'@context': 'https://schema.org',
			'@type': 'ItemList',
			name: 'Open public games',
			dateModified: '2026-12-25T13:00:00.000Z',
			numberOfItems: 1
		});
		expect(feed.itemListElement[0]).toEqual({
			'@type': 'Event',
			name: 'Friday night',
			description: 'Relaxed, we explain as we go.',
			url: 'https://app.test/public-games/123456',
			startDate: '2026-12-26T20:00:00.000Z',
			eventStatus: 'https://schema.org/EventScheduled',
			eventAttendanceMode: 'https://schema.org/OnlineEventAttendanceMode',
			location: { '@type': 'VirtualLocation', url: 'https://app.test/public-games/123456' },
			inLanguage: 'de',
			maximumAttendeeCapacity: 4,
			remainingAttendeeCapacity: 2,
			isAccessibleForFree: true,
			organizer: { '@type': 'Person', name: 'nightowl', url: 'https://app.test/u/nightowl' },
			about: { '@type': 'Game', name: 'Clocktower' },
			keywords: ['tag:new', 'tag:recorded'],
			additionalProperty: [
				{ '@type': 'PropertyValue', propertyID: 'script', value: 'Friday Mix' },
				{ '@type': 'PropertyValue', propertyID: 'talk', value: 'video' },
				{ '@type': 'PropertyValue', propertyID: 'spectators', value: true },
				{ '@type': 'PropertyValue', propertyID: 'begun', value: false }
			]
		});
	});

	it("leaves out players' names, the room's country, its files and its rules", () => {
		const text = JSON.stringify(openGamesFeed([game()], site, 0, words));
		for (const kept of ['Ada Lovelace', 'Grace', 'DE"', 'Be kind', 'rating'])
			expect(text).not.toContain(kept);
	});

	it('has no open seats once a game has begun, and no start time or host when it has none', () => {
		const begun = game({
			playing: { kind: 'night', number: 1 },
			noSpectators: true,
			host: undefined,
			listing: { ...game().listing, startsAt: undefined, description: '' }
		});
		const [event] = openGamesFeed([begun], site, 0, words).itemListElement;
		expect(event.remainingAttendeeCapacity).toBe(0);
		expect(event).not.toHaveProperty('startDate');
		expect(event).not.toHaveProperty('organizer');
		expect(event).not.toHaveProperty('description');
		expect(event.additionalProperty).toContainEqual({
			'@type': 'PropertyValue',
			propertyID: 'spectators',
			value: false
		});
		expect(event.additionalProperty).toContainEqual({
			'@type': 'PropertyValue',
			propertyID: 'begun',
			value: true
		});
	});
});
