/**
 * A scheduled game or an event as an entry for the person's own calendar (plan M171): a file any calendar
 * opens (iCalendar, RFC 5545, rfc-editor.org/rfc/rfc5545), or a link that fills in Google
 * Calendar's new event. The app only makes it as they ask; nothing of their calendar comes back.
 */
import { BRAND } from '#lib/core/brand.ts';
import type { ScheduleRepeat } from './schedule.ts';

/** A game has no end of its own; a calendar needs one. */
export const CALENDAR_HOURS = 3;

interface CalendarPage {
	id: string;
	name: string;
	about: string;
	place: string;
	/** Its page in the app. */
	url: string;
}
export interface CalendarGame extends CalendarPage {
	at: number;
	repeats: ScheduleRepeat;
}
/** One of whole days, such as `2027-07-09`, the last one too: the same days wherever it is read. */
export interface CalendarDays extends CalendarPage {
	from: string;
	to: string;
}
export type CalendarEntry = CalendarGame | CalendarDays;

/** A moment as calendars write it, in UTC: `20261224T233000Z`. */
const stamp = (at: number) => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, '');
/** A day as calendars write it: `20270709`. */
const dayStamp = (at: number) => stamp(at).slice(0, 8);

/** When it starts and ends, and how a calendar file marks whole days. The end is the day after. */
function times(entry: CalendarEntry): { start: string; end: string; kind: string } {
	if ('at' in entry) {
		const end = entry.at + CALENDAR_HOURS * 60 * 60 * 1000;
		return { start: stamp(entry.at), end: stamp(end), kind: '' };
	}
	const after = Date.parse(entry.to) + 24 * 60 * 60 * 1000;
	return { start: dayStamp(Date.parse(entry.from)), end: dayStamp(after), kind: ';VALUE=DATE' };
}

const RULES: Record<ScheduleRepeat, string | undefined> = {
	never: undefined,
	week: 'FREQ=WEEKLY',
	fortnight: 'FREQ=WEEKLY;INTERVAL=2'
};

const ruleOf = (entry: CalendarEntry) => ('repeats' in entry ? RULES[entry.repeats] : undefined);

const escaped = (text: string) =>
	text.replace(/[\\;,]/g, (c) => `\\${c}`).replace(/\r\n|\r|\n/g, '\\n');

/** A line over 75 bytes goes on in the next, after a space; never inside a character. */
function folded(line: string): string {
	const bytes = new TextEncoder();
	const lines: string[] = [];
	let now = '';
	let size = 0;
	for (const c of line) {
		const more = bytes.encode(c).length;
		if (size + more > 75) {
			lines.push(now);
			now = ' ';
			size = 1;
		}
		now += c;
		size += more;
	}
	return [...lines, now].join('\r\n');
}

/** What the entry says under its name: what the poster wrote, then the game's page. */
const details = (game: CalendarEntry) => [game.about, game.url].filter(Boolean).join('\n\n');

/** It as a calendar file's text. */
export function calendarFile(game: CalendarEntry, now: number): string {
	const rule = ruleOf(game);
	const { start, end, kind } = times(game);
	return (
		[
			'BEGIN:VCALENDAR',
			'VERSION:2.0',
			`PRODID:-//${escaped(BRAND.name)}//EN`,
			'BEGIN:VEVENT',
			`UID:${game.id}@${new URL(game.url).hostname}`,
			`DTSTAMP:${stamp(now)}`,
			`DTSTART${kind}:${start}`,
			`DTEND${kind}:${end}`,
			...(rule ? [`RRULE:${rule}`] : []),
			`SUMMARY:${escaped(game.name)}`,
			`DESCRIPTION:${escaped(details(game))}`,
			...(game.place ? [`LOCATION:${escaped(game.place)}`] : []),
			`URL:${game.url}`,
			'END:VEVENT',
			'END:VCALENDAR'
		]
			.map(folded)
			.join('\r\n') + '\r\n'
	);
}

/** Google Calendar's new event page, filled in with it. */
export function googleCalendarUrl(game: CalendarEntry): string {
	const url = new URL('https://calendar.google.com/calendar/render');
	const rule = ruleOf(game);
	const { start, end } = times(game);
	url.searchParams.set('action', 'TEMPLATE');
	url.searchParams.set('text', game.name);
	url.searchParams.set('dates', `${start}/${end}`);
	url.searchParams.set('details', details(game));
	if (game.place) url.searchParams.set('location', game.place);
	if (rule) url.searchParams.set('recur', `RRULE:${rule}`);
	return url.href;
}
