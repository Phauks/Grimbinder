/**
 * What happened to one part on one day (Trevor, 2026-12-26: "Allow clicking into individual status
 * line items to see specifics for that date"). Each day's bar is a button; what it opens waits in a
 * `<template>`, and script.ts puts it in the one dialog.
 */
import {
	type DayReport,
	type PartReport,
	type Problem,
	type Span,
	type StatusPart,
	type StatusRecord
} from '../../src/lib/core/status/status.ts';
import { icon } from './icons.ts';
import {
	escape,
	percent,
	stepsOf,
	stepsOfSilence,
	stepsOfWork,
	timeline,
	TOLD_SILENCE,
	when,
	type Clock,
	type Step
} from './steps.ts';
import { length, PARTS, PLANNED, SILENCE } from './words.ts';

/** Always as tall, so the arrows stay put from day to day. */
export const DAY_DIALOG = `<dialog aria-labelledby="day"><header><div aria-live="polite"><h2 id="day"></h2><p class="muted"></p></div><button type="button" class="button x" aria-label="Close">${icon('close')}</button></header><div class="about" tabindex="0"></div><footer><button type="button" class="button" data-step="-1">${icon('caret')}<span></span></button><button type="button" class="button" data-step="1"><span></span>${icon('caret')}</button></footer></dialog>`;

interface Event extends Span {
	title: string;
	steps: Step[];
}

/** The problem as only `part` saw it; undefined when it never reached that part. */
function forPart(problem: Problem, part: StatusPart): Problem | undefined {
	const down = problem.down.filter((each) => each.part === part);
	if (!down.length) return undefined;
	const ends = down.map(({ to }) => to);
	return {
		...problem,
		down,
		from: Math.min(...down.map(({ from }) => from)),
		to: ends.every((to) => to !== undefined) ? Math.max(...ends) : undefined
	};
}

function eventsOf(record: StatusRecord, part: StatusPart): Event[] {
	return [
		...record.problems
			.map((problem) => forPart(problem, part))
			.filter((problem) => problem !== undefined)
			.map((problem) => ({
				from: problem.from,
				to: problem.to,
				title: problem.title ? escape(problem.title) : PARTS[part][problem.to ? 'was' : 'is'],
				steps: stepsOf(problem)
			})),
		...record.maintenance.map((work) => ({ ...work, title: PLANNED, steps: stepsOfWork(work) })),
		...record.unknown
			.filter(({ from, to }) => to! - from >= TOLD_SILENCE)
			.map((silence) => ({ ...silence, title: SILENCE, steps: stepsOfSilence(silence) }))
	].sort((a, b) => a.from - b.from);
}

/** The day in a few words: its bar's name and the first line of its details. */
function summary({ state, lost }: DayReport, asOf: string | undefined): string {
	if (lost) return `Down for ${length(lost)}`;
	if (state === 'planned') return PLANNED;
	if (state === 'none') return 'No data';
	return asOf ? `Working as of ${asOf}` : 'Working all day';
}

/** A part's days as buttons, and what each opens. Days alike share one `<template>`. */
export function dayDetails(
	record: StatusRecord,
	{ part, days }: PartReport,
	starts: readonly number[],
	reader: Clock
): { bars: string; details: string } {
	const events = eventsOf(record, part);
	const ids = new Map<string, string>();
	const bars = days.map((day, index) => {
		const start = starts[index];
		const end = starts[index + 1] ?? Infinity;
		const said = summary(day, end === Infinity ? reader.time(record.checkedAt) : undefined);
		const about = aboutDay(record, day, said, [start, end], events, reader);
		const id = ids.get(about) ?? `${part}-about-${ids.size}`;
		ids.set(about, id);
		const name = `${reader.day(start)}: ${said}`;
		return `<button type="button" id="${part}-${start}" tabindex="${end === Infinity ? 0 : -1}" aria-haspopup="dialog" aria-label="${name}" title="${name}" data-day="${reader.weekday(start)}" data-date="${reader.day(start)}" data-about="${id}"><i class="${day.state}"></i></button>`;
	});
	const details = [...ids].map(([about, id]) => `<template id="${id}">${about}</template>`);
	return { bars: bars.join(''), details: details.join('') };
}

const MARKS = { ok: 'ok', some: 'bad', bad: 'bad', planned: 'work', none: undefined } as const;

function aboutDay(
	{ since }: StatusRecord,
	{ state, uptime }: DayReport,
	said: string,
	[start, end]: [number, number],
	events: Event[],
	reader: Clock
): string {
	const mark = MARKS[state];
	const share = uptime === undefined ? '' : `<strong>${percent(uptime)} uptime</strong>`;
	const top = `<div class="sum"><span class="${state}">${mark ? icon(mark) : ''}${said}</span>${share}</div>`;
	const there = events
		.filter(({ from, to = Infinity }) => from < end && to > start)
		.map(
			(each) =>
				`<div class="event"><h3>${each.title}</h3><p class="muted">${when(each, reader)}</p>${timeline(each.steps, reader.day(start), reader)}</div>`
		);
	if (since >= end) there.push(`<p class="muted">Checks started on ${reader.day(since)}.</p>`);
	else if (since > start)
		there.unshift(`<p class="muted">Checks started at ${reader.time(since)}.</p>`);
	if (!there.length) there.push('<p class="muted">No events.</p>');
	return top + there.join('');
}
