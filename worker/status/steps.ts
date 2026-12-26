/** What happened and when, as the status page tells it: in its History and in each day's details. */
import {
	MINUTE,
	STATUS_PARTS,
	type PlannedWork,
	type Problem,
	type Span,
	type StatusPart
} from '../../src/lib/core/status/status.ts';
import { length, PARTS, reaches } from './words.ts';

export const escape = (text: string) =>
	text.replace(/[&<>"']/g, (letter) => `&#${letter.charCodeAt(0)};`);

/** Rounded down, so 100% means nothing at all went wrong. */
export const percent = (share: number | undefined): string => {
	if (share === undefined) return '';
	const down = Math.floor(share * 10_000 + 1e-6) / 100;
	return share === 1 ? '100%' : `${down.toFixed(2)}%`;
};

type Say = (time: number) => string;
/** Dates and times on the reader's clock. */
export function clock(zone: string) {
	const say = (options: Intl.DateTimeFormatOptions): Say => {
		const format = new Intl.DateTimeFormat('en-US', { timeZone: zone, ...options });
		return (time) => format.format(time);
	};
	return {
		time: say({ hour: 'numeric', minute: '2-digit' }),
		timeAndZone: say({ hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }),
		day: say({ month: 'long', day: 'numeric' }),
		weekday: say({ weekday: 'long', month: 'long', day: 'numeric' })
	};
}
export type Clock = ReturnType<typeof clock>;

/** "December 14, 8:14 PM to 8:56 PM · 42 minutes" */
export function when({ from, to }: Span, { day, time }: Clock): string {
	if (!to) return `Since ${day(from)}, ${time(from)}`;
	const end = day(to) === day(from) ? time(to) : `${day(to)}, ${time(to)}`;
	return `${day(from)}, ${time(from)} to ${end} · <span class="whole">${length(to - from)}</span>`;
}

export interface Step {
	at: number;
	text: string;
}

/** What happened in a problem, step by step, oldest first. */
export function stepsOf({ down, notes = [], to: ended }: Problem): Step[] {
	const parts = (pick: (each: Problem['down'][number]) => boolean): StatusPart[] =>
		STATUS_PARTS.filter((part) => down.some((each) => each.part === part && pick(each)));
	const times = (of: 'from' | 'to') => [...new Set(down.flatMap((each) => each[of] ?? []))];
	return [
		...times('from').map((at) => ({
			at,
			text: reaches(
				parts(({ from }) => from === at),
				ended ? 'was' : 'is'
			)
		})),
		...times('to').map((at) => ({
			at,
			text: parts(({ to }) => to === at)
				.map((part) => PARTS[part].again)
				.join(' ')
		})),
		...notes.map(({ at, text }) => ({ at, text: escape(text) }))
	].sort((a, b) => a.at - b.at);
}

export const stepsOfWork = ({ from, to, message }: PlannedWork): Step[] => [
	{
		at: from,
		text: `We closed the site for planned maintenance.${message ? ` ${escape(message)}` : ''}`
	},
	...(to ? [{ at: to, text: 'We opened the site again.' }] : [])
];

/** Each step with its time, and its day too where that isn't `today`. */
export function timeline(steps: Step[], today: string, { time, day }: Clock): string {
	const items = steps.map(
		({ at, text }) =>
			`<li><time class="muted" datetime="${new Date(at).toISOString()}">${day(at) === today ? '' : `${day(at)}, `}${time(at)}</time><p>${text}</p></li>`
	);
	return `<ol class="steps">${items.join('')}</ol>`;
}

export const stepsOfSilence = ({ from }: Span): Step[] => [
	{ at: from, text: "We don't know how the site was doing after this." }
];

/** Silences shorter than this would only fill the list. */
export const TOLD_SILENCE = 10 * MINUTE;
