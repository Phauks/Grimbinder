/** What the status page says. Only this Worker uses it, so it isn't among the app's own messages. */
import type { DayState, StatusPart } from '../../src/lib/core/status/status.ts';

/** `name` heads its row; `is` and `was` make "Online games are down"; `it` goes in a sentence. */
export const PARTS: Record<
	StatusPart,
	{ name: string; is: string; was: string; again: string; it: string }
> = {
	site: {
		name: 'Website',
		is: 'The website is down',
		was: 'The website was down',
		again: 'The website is working again.',
		it: 'the website'
	},
	accounts: {
		name: 'Accounts and Workshop',
		is: 'Accounts and the Workshop are down',
		was: 'Accounts and the Workshop were down',
		again: 'Accounts and the Workshop are working again.',
		it: 'accounts and the Workshop'
	},
	rooms: {
		name: 'Online games',
		is: 'Online games are down',
		was: 'Online games were down',
		again: 'Online games are working again.',
		it: 'online games'
	},
	calls: {
		name: 'Voice and video calls',
		is: 'Voice and video calls are down',
		was: 'Voice and video calls were down',
		again: 'Voice and video calls are working again.',
		it: 'voice and video calls'
	}
};

export const DAY_WORDS: Record<DayState, string> = {
	ok: 'Working',
	some: 'Under an hour down',
	bad: 'Over an hour down',
	planned: 'Maintenance',
	none: 'No data'
};

export const PLANNED = 'Planned maintenance';
/** A stretch without checks. */
export const SILENCE = 'No data';

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;

/** How long, in its two largest units: "1 hour 8 minutes". */
export function length(ms: number): string {
	const minutes = Math.max(1, Math.round(ms / 60_000));
	const parts = [
		[Math.floor(minutes / 1440), 'day'],
		[Math.floor(minutes / 60) % 24, 'hour'],
		[minutes % 60, 'minute']
	] as const;
	const first = parts.findIndex(([count]) => count > 0);
	return parts
		.slice(first, first + 2)
		.filter(([count]) => count > 0)
		.map(([count, unit]) => plural(count, unit))
		.join(' ');
}

const list = new Intl.ListFormat('en-US');
export const reaches = (parts: StatusPart[], tense: 'is' | 'was'): string =>
	`Our checks ${tense === 'is' ? "can't" : "couldn't"} reach ${list.format(parts.map((part) => PARTS[part].it))}.`;

/** "Online games are down", for however many parts. */
export function headline(parts: StatusPart[], tense: 'is' | 'was'): string {
	if (parts.length === 1) return PARTS[parts[0]][tense];
	const all = parts.length === Object.keys(PARTS).length;
	if (tense === 'is') return all ? 'Everything is down' : 'Several parts are down';
	return all ? 'Everything was down' : 'Several parts were down';
}
