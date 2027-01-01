import { describe, expect, it } from 'vitest';
import {
	clashingGame,
	currentStart,
	draftOf,
	isHere,
	nextReminder,
	parseDraft,
	parseSchedulePath,
	reminderDue,
	SCHEDULE_CLASH_MS,
	SCHEDULE_HERE_FROM_MS,
	SCHEDULE_OVER_AFTER_MS,
	type ScheduleSummary,
	type ScheduleView
} from './schedule.ts';

const NOW = Date.UTC(2026, 11, 18, 18, 0);
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

const draft = {
	name: '  Thursday night town ',
	games: ['botc', 'werewolf', 'botc'],
	host: 'needed',
	about: 'Weekly.',
	tags: ['casual', 'teaching'],
	players: 'new',
	at: NOW + 6 * DAY,
	repeats: 'week',
	seats: 12,
	location: 'online',
	place: 'ignored online',
	visibility: ['public', 'THUR6789', 'THUR6789']
};

describe('parseDraft', () => {
	it('keeps a good draft, tidied', () => {
		expect(parseDraft(draft, NOW)).toEqual({
			name: 'Thursday night town',
			games: ['botc', 'werewolf'],
			host: 'needed',
			about: 'Weekly.',
			tags: ['teaching', 'casual'],
			players: 'new',
			at: NOW + 6 * DAY,
			repeats: 'week',
			seats: 12,
			location: 'online',
			place: '',
			visibility: ['public', 'THUR6789']
		});
	});

	it('keeps a time zone it can write a time in, and drops any other', () => {
		expect(parseDraft({ ...draft, zone: 'America/Puerto_Rico' }, NOW)?.zone).toBe(
			'America/Puerto_Rico'
		);
		for (const zone of ['Mars/Olympus', 5, 'x'.repeat(100)]) {
			expect(parseDraft({ ...draft, zone }, NOW)).not.toHaveProperty('zone');
		}
	});

	it('keeps the place in person', () => {
		expect(parseDraft({ ...draft, location: 'person', place: 'Back room' }, NOW)?.place).toBe(
			'Back room'
		);
	});

	it.each([
		['no name', { name: ' ' }],
		['no game', { games: [] }],
		['a bad game id', { games: ['Bad Id'] }],
		['an unknown host', { host: 'someone' }],
		['an unknown tag', { tags: ['loud'] }],
		['an unknown Players choice', { players: 'pros' }],
		['a time long past', { at: NOW - 7 * HOUR }],
		['a time too far ahead', { at: NOW + 70 * DAY }],
		['too few seats', { seats: 2 }],
		['a bad group code', { visibility: ['nope'] }],
		['an unknown repeat', { repeats: 'daily' }]
	])('refuses %s', (_, change) => {
		expect(parseDraft({ ...draft, ...change }, NOW)).toBeUndefined();
	});
});

describe('currentStart', () => {
	it('is the start until the game is over', () => {
		expect(currentStart(NOW, 'never', NOW + SCHEDULE_OVER_AFTER_MS - 1)).toBe(NOW);
		expect(currentStart(NOW, 'never', NOW + SCHEDULE_OVER_AFTER_MS)).toBeUndefined();
	});

	it('moves a repeating game to its next date', () => {
		expect(currentStart(NOW, 'week', NOW + SCHEDULE_OVER_AFTER_MS)).toBe(NOW + 7 * DAY);
		expect(currentStart(NOW, 'fortnight', NOW + 20 * DAY)).toBe(NOW + 28 * DAY);
		expect(currentStart(NOW, 'week', NOW + 7 * DAY + SCHEDULE_OVER_AFTER_MS)).toBe(NOW + 14 * DAY);
	});
});

describe('isHere', () => {
	it('counts someone seen lately, from a while before the start', () => {
		const at = NOW + SCHEDULE_HERE_FROM_MS;
		expect(isHere(NOW - 1000, at, NOW)).toBe(true);
		expect(isHere(NOW - 1000, at + 1, NOW)).toBe(false);
		expect(isHere(NOW - 5 * 60 * 1000, at, NOW)).toBe(false);
		expect(isHere(undefined, at, NOW)).toBe(false);
	});
});

describe('reminders', () => {
	const row = { id: 'a', minutes: 60, sent: null };
	const at = NOW + DAY;

	it('is due from its moment until the start, once for each start', () => {
		expect(reminderDue(row, at, at - HOUR - 1)).toBe(false);
		expect(reminderDue(row, at, at - HOUR)).toBe(true);
		expect(reminderDue(row, at, at)).toBe(false);
		expect(reminderDue({ ...row, sent: at }, at, at - HOUR)).toBe(false);
		expect(reminderDue({ ...row, sent: at - 7 * DAY }, at, at - HOUR)).toBe(true);
	});

	it('looks again at the soonest one left, then after a game that repeats', () => {
		const early = { id: 'b', minutes: 24 * 60, sent: at };
		expect(nextReminder([row, early], at, 'never', NOW)).toBe(at - HOUR);
		expect(nextReminder([early], at, 'never', NOW)).toBeUndefined();
		expect(nextReminder([early], at, 'week', NOW)).toBe(at + SCHEDULE_OVER_AFTER_MS);
		expect(nextReminder([], at, 'week', NOW)).toBeUndefined();
	});
});

describe('parseSchedulePath', () => {
	it('reads a game and its action', () => {
		expect(parseSchedulePath('/api/scheduled/abcdefghij')).toEqual({ id: 'abcdefghij' });
		expect(parseSchedulePath('/api/scheduled/abcdefghij/going')).toEqual({
			id: 'abcdefghij',
			action: 'going'
		});
	});

	it('refuses anything else', () => {
		expect(parseSchedulePath('/api/scheduled/abcdefghij/delete')).toBeUndefined();
		expect(parseSchedulePath('/api/scheduled/abcdefghil')).toBeUndefined();
		expect(parseSchedulePath('/api/scheduled/public')).toBeUndefined();
	});
});

describe('draftOf', () => {
	it('gives the poster back what they set', () => {
		const view = {
			...(parseDraft(draft, NOW) as object),
			id: 'abcdefghij',
			host: null,
			going: 0,
			open: false,
			role: 'not',
			public: true,
			groups: [{ name: 'Thursday Clocktower', code: 'THUR6789' }, { name: 'Other' }],
			postedBy: { id: 'a', username: 'ann', icon: null },
			mine: true,
			people: [],
			waiting: []
		} as unknown as ScheduleView;
		expect(draftOf(view)).toMatchObject({ host: 'needed', visibility: ['public', 'THUR6789'] });
	});
});

describe('clashing games', () => {
	const game = (id: string, at: number, role: ScheduleSummary['role']) =>
		({ id, at, role }) as ScheduleSummary;
	const asked = game('asked', NOW, 'not');

	it('is one of yours starting close to it', () => {
		const late = game('late', NOW + HOUR, 'going');
		const early = game('early', NOW - HOUR, 'host');
		expect(clashingGame(asked, [asked, late])).toBe(late);
		expect(clashingGame(asked, [early])).toBe(early);
	});

	it('is none for a game further off, one you only might go to, or a cancelled one', () => {
		expect(
			clashingGame(asked, [
				game('far', NOW + SCHEDULE_CLASH_MS, 'going'),
				game('maybe', NOW, 'maybe'),
				{ ...game('off', NOW, 'going'), cancelled: true }
			])
		).toBeUndefined();
	});

	it('is none for a game you already go to', () => {
		const other = game('other', NOW, 'going');
		expect(clashingGame(game('asked', NOW, 'going'), [other])).toBeUndefined();
	});
});
