import { describe, expect, it } from 'vitest';
import { calendarFile, googleCalendarUrl, type CalendarGame } from './calendar.ts';

const game: CalendarGame = {
	id: 'abcdefghij',
	name: 'Town; night, one',
	about: 'Bring a friend.\nNew players welcome.',
	place: 'The back room',
	at: Date.UTC(2026, 11, 24, 23, 30),
	repeats: 'fortnight',
	url: 'https://example.com/scheduled/abcdefghij'
};

describe('calendarFile', () => {
	it('writes the game as one event in UTC, its text escaped', () => {
		const lines = calendarFile(game, Date.UTC(2026, 11, 20)).split('\r\n');
		expect(lines).toContain('DTSTART:20261224T233000Z');
		expect(lines).toContain('DTEND:20261225T023000Z');
		expect(lines).toContain('DTSTAMP:20261220T000000Z');
		expect(lines).toContain('RRULE:FREQ=WEEKLY;INTERVAL=2');
		expect(lines).toContain('SUMMARY:Town\\; night\\, one');
		expect(lines).toContain('UID:abcdefghij@example.com');
		expect(lines.slice(-2)).toEqual(['END:VCALENDAR', '']);
	});

	it('folds lines to 75 bytes, which read back whole', () => {
		const about = 'Été 🌙 '.repeat(40).trim();
		const text = calendarFile({ ...game, about }, 0);
		const sizes = text.split('\r\n').map((line) => new TextEncoder().encode(line).length);
		expect(Math.max(...sizes)).toBeLessThanOrEqual(75);
		expect(text.replace(/\r\n /g, '')).toContain(about);
	});

	it('leaves out what the game has none of', () => {
		const text = calendarFile({ ...game, repeats: 'never', place: '' }, 0);
		expect(text).not.toMatch(/RRULE|LOCATION/);
	});
});

it('marks whole days, up to the day after the last', () => {
	const { at, repeats, ...page } = game;
	void at;
	void repeats;
	const days = { ...page, from: '2027-01-30', to: '2027-01-31' };
	const lines = calendarFile(days, 0).split('\r\n');
	expect(lines).toContain('DTSTART;VALUE=DATE:20270130');
	expect(lines).toContain('DTEND;VALUE=DATE:20270201');
	expect(new URL(googleCalendarUrl(days)).searchParams.get('dates')).toBe('20270130/20270201');
});

describe('googleCalendarUrl', () => {
	it('fills in a new event', () => {
		const url = new URL(googleCalendarUrl(game));
		expect(url.host).toBe('calendar.google.com');
		expect(url.searchParams.get('dates')).toBe('20261224T233000Z/20261225T023000Z');
		expect(url.searchParams.get('text')).toBe(game.name);
		expect(url.searchParams.get('recur')).toBe('RRULE:FREQ=WEEKLY;INTERVAL=2');
	});
});
