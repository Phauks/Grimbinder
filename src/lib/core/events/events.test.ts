import { describe, expect, it } from 'vitest';
import {
	byDay,
	checkedEvent,
	daysFit,
	isDone,
	isOver,
	mapUrl,
	matchesEvent,
	MAX_WAITING_EACH,
	parseEventPicture,
	readSaveEvent,
	savedEvents,
	type SaveEvent,
	type StoredEvent
} from './events.ts';

const NOW = Date.UTC(2027, 0, 1, 12);
const HASH = 'a'.repeat(64);
const good = {
	name: ' Dice  Weekend ',
	about: 'One\r\n\r\nTwo',
	from: '2027-07-09',
	to: '2027-07-11',
	place: { venue: 'Town Hall', city: 'Springfield', country: 'us' },
	site: 'example.com/dice',
	links: ['https://discord.gg/abc?ref=me', 'nonsense'],
	pictures: [HASH]
};
const read = (more: object = {}) => readSaveEvent({ ...good, ...more }, NOW);
const asked = (more: object = {}) => read(more) as SaveEvent;

describe('what someone sends', () => {
	it('is read, with its links checked', () => {
		expect(read()).toEqual({
			...good,
			name: 'Dice Weekend',
			about: 'One\n\nTwo',
			site: 'https://example.com/dice',
			links: ['https://discord.gg/abc']
		});
		expect(read({ place: undefined, ages: 'adults', conduct: 'example.com/rules' })).toMatchObject({
			ages: 'adults',
			conduct: 'https://example.com/rules'
		});
	});

	it.each([
		['no name', { name: ' ' }],
		['no site', { site: '' }],
		['a site that is not one', { site: 'javascript:alert(1)' }],
		['a place with no venue', { place: { city: 'Springfield', country: 'us' } }],
		['a country nobody knows', { place: { ...good.place, country: 'zz' } }],
		['an age rule of its own', { ages: '21' }],
		['rules that are not a link', { conduct: 'be nice' }],
		['a day that is not one', { from: '2027-02-30' }],
		['the days the wrong way round', { from: '2027-07-12' }],
		['days that are over', { from: '2026-12-01', to: '2026-12-02' }],
		['days too far apart', { to: '2027-12-01' }],
		['days too far ahead', { from: '2037-07-09', to: '2037-07-09' }],
		['a picture from elsewhere', { pictures: ['https://example.com/a.png'] }],
		['no list of pictures', { pictures: undefined }],
		['an id that is a path', { id: '../a' }]
	])('is refused with %s', (_, more) => expect(read(more)).toBeUndefined());
});

it('is over once its last day has ended everywhere', () => {
	const lastDay = { to: '2027-07-11' };
	expect(isOver(lastDay, Date.UTC(2027, 6, 12, 11, 59))).toBe(false);
	expect(isOver(lastDay, Date.UTC(2027, 6, 12, 12))).toBe(true);
	expect(daysFit('', '', NOW)).toBe(false);
});

describe('saving', () => {
	const player = { account: 'p1', admin: false };
	const admin = { account: 'a1', admin: true };
	const save = (events: StoredEvent[], event: SaveEvent, who = player) =>
		savedEvents(events, event, who, NOW) as { events: StoredEvent[]; id: string };

	it('waits for an admin, and only its own may be changed until then', () => {
		const { events, id } = save([], asked());
		expect(events).toMatchObject([{ id: 'dice-weekend', by: 'p1' }]);
		expect(events[0].checked).toBeUndefined();
		const change = asked({ id, name: 'Another name' });
		expect(savedEvents(events, change, { account: 'p2', admin: false }, NOW)).toBe('gone');
		expect(save(events, change).events).toMatchObject([{ id, name: 'Another name', by: 'p1' }]);

		// Once it is up it is no longer theirs, and nothing says it was.
		const up = [checkedEvent(events[0], NOW)];
		expect(up[0]).not.toHaveProperty('by');
		expect(up[0]).not.toHaveProperty('suggested');
		expect(up[0]).not.toHaveProperty('saved');
		expect(savedEvents(up, change, player, NOW)).toBe('gone');
		expect(save(up, change, admin).events).toMatchObject([{ name: 'Another name', checked: NOW }]);
	});

	it('stops waiting after 90 days, or once it is over', () => {
		const [event] = save([], asked({ from: '2027-12-01', to: '2027-12-01' })).events;
		const days = (n: number) => NOW + n * 24 * 60 * 60 * 1000;
		expect([isDone(event, days(90)), isDone(event, days(91))]).toEqual([false, true]);
		const up = checkedEvent(event, NOW);
		expect([isDone(up, days(91)), isDone(up, days(400))]).toEqual([false, true]);
	});

	it('shows at once from an admin, at an address of its own', () => {
		expect(save([], asked({ name: 'Add' }), admin)).toMatchObject({
			id: 'add-2',
			events: [{ checked: NOW }]
		});
	});

	it('stops at a few waiting from one account', () => {
		let events: StoredEvent[] = [];
		for (let i = 0; i < MAX_WAITING_EACH; i++) events = save(events, asked()).events;
		expect(savedEvents(events, asked(), player, NOW)).toBe('waiting');
		expect(save(events, asked(), { account: 'p2', admin: false }).id).toBe('dice-weekend-6');
	});
});

it('is found by its words and place, the next first', () => {
	const event = { ...asked(), id: 'a', checked: NOW };
	expect(matchesEvent(event, 'spring DICE', 'all')).toBe(true);
	expect(matchesEvent(event, 'dice', 'gb')).toBe(false);
	expect(matchesEvent(event, '', 'online')).toBe(false);
	expect(matchesEvent({ ...event, place: undefined }, '', 'online')).toBe(true);
	expect(matchesEvent(event, '', 'all', 'board-games')).toBe(false);
	const typed = { ...event, types: asked({ types: ['wargames', 'board-games'] }).types };
	expect(typed.types).toEqual(['board-games', 'wargames']);
	expect(matchesEvent(typed, 'dice', 'us', 'board-games')).toBe(true);
	expect(matchesEvent(typed, '', 'all', 'social-deduction')).toBe(false);
	const early = { ...event, from: '2027-07-01' };
	expect([event, early].sort(byDay)).toEqual([early, event]);
});

it('refuses a type it doesn’t know, and keeps the page a quote is from only with the quote', () => {
	expect(read({ types: ['chess'] })).toBeUndefined();
	expect(asked({ types: [] }).types).toBeUndefined();
	expect(asked({ quoted: 'example.com/about' }).quoted).toBe('https://example.com/about');
	expect(asked({ about: '', quoted: 'example.com/about' }).quoted).toBeUndefined();
});

it('names a picture by its event and hash', () => {
	expect(parseEventPicture(`/api/events/dice/picture/${HASH}`)).toEqual({ id: 'dice', hash: HASH });
	expect(parseEventPicture('/api/events/dice/picture/events.json')).toBeUndefined();
});

it('searches Google Maps for a place, whatever letters its name has', () => {
	expect(mapUrl('Aztec Hotel & Spa, Bristol')).toBe(
		'https://www.google.com/maps/search/?api=1&query=Aztec+Hotel+%26+Spa%2C+Bristol'
	);
});
