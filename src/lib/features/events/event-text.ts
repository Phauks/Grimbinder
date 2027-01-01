import type { EventContent, EventDay, EventPart } from '#lib/core/events/events.ts';
import type { ProfileLink } from '#lib/core/profile/links.ts';
import { linkFacts } from '#lib/core/profile/links.ts';
import { intl, t } from '#lib/i18n/locale.svelte.ts';

type Days = Pick<EventContent, 'from' | 'to'>;

/** A day is the event's own, so it reads the same in every time zone. */
const day = (at: EventDay, format: Intl.DateTimeFormatOptions) =>
	intl.date(Date.parse(at), { ...format, timeZone: 'UTC' });

const PART_NAMES = {
	name: 'events.name',
	when: 'events.when',
	where: 'events.where',
	tickets: 'events.tickets',
	ages: 'events.ages',
	site: 'events.site',
	about: 'events.about',
	pictures: 'events.pictures',
	conduct: 'events.conduct',
	links: 'events.links'
} as const satisfies Record<EventPart, string>;

/** What an admin changed: "Tickets, Ages, and Links". */
export const editedText = (parts: readonly EventPart[]) =>
	intl.list(parts.map((part) => t(PART_NAMES[part])));

/** The heading it is listed under: "July 2027". */
export const monthOf = ({ from }: Days) => day(from, { month: 'long', year: 'numeric' });

export const dayNumber = (at: EventDay) => day(at, { day: 'numeric' });
export const shortDay = (at: EventDay) => day(at, { month: 'short', day: 'numeric' });
export const sameMonth = ({ from, to }: Days) => from.slice(0, 7) === to.slice(0, 7);

/** "Jul 9 to 11, 2027". */
export function daysText({ from, to }: Days): string {
	const year = from.slice(0, 4);
	const last = day(to, { month: 'short', day: 'numeric', year: 'numeric' });
	if (from === to) return last;
	if (from.slice(0, 7) === to.slice(0, 7))
		return `${t('events.days', { from: shortDay(from), to: dayNumber(to) })}, ${year}`;
	return t('events.days', { from: shortDay(from), to: last });
}

/** "Friday to Sunday", or "Fri to Sun" in a list. */
export function weekdaysText({ from, to }: Days, weekday: 'long' | 'short'): string {
	const first = day(from, { weekday });
	return from === to ? first : t('events.days', { from: first, to: day(to, { weekday }) });
}

export const countryText = (code: string) => intl.region(code.toUpperCase());

export const checkedText = (at: number) =>
	t('events.checked', { date: intl.date(at, { month: 'short', day: 'numeric', year: 'numeric' }) });

export const siteText = (site: ProfileLink) => linkFacts(site).host;
