/**
 * What the public status page knows (M207; Trevor, 2026-12-26: "it should also have uptime reports
 * and issue reports relating to uptime"). A Worker of its own checks each part of the site every
 * minute (worker/status/) and hands the answers to `afterCheck`. Only what went wrong is kept: a
 * minute nothing is said about was a good one. Times are milliseconds since the epoch.
 */

/** What is checked, in the order the page shows it. */
export const STATUS_PARTS = ['site', 'accounts', 'rooms', 'calls'] as const;
export type StatusPart = (typeof STATUS_PARTS)[number];

/** From one moment to another; no `to` while it is still going on. */
export interface Span {
	from: number;
	to?: number;
}

export interface Downtime extends Span {
	part: StatusPart;
}

/** What an admin wrote about a problem, for everyone to read. */
export interface StatusNote {
	at: number;
	text: string;
}

/** One stretch of trouble, whichever parts it reached. When it began tells it from the others. */
export interface Problem extends Span {
	down: Downtime[];
	/** An admin's name for it, in place of which parts were down. */
	title?: string;
	/** Newest first. */
	notes?: StatusNote[];
}

export const MAX_STATUS_TITLE = 80;
export const MAX_STATUS_NOTE = 500;

/** What an admin changes about the problem that began at `problem`. */
export interface ProblemChange {
	problem: number;
	/** Its title from now on; empty goes back to which parts were down. */
	title?: string;
	/** One more note. */
	note?: string;
	/** When the note to take away was written. */
	remove?: number;
}

export interface PlannedWork extends Span {
	message?: string;
}

/** Everything the page is drawn from. */
export interface StatusRecord {
	/** The first check there ever was. */
	since: number;
	/** The last one. */
	checkedAt: number;
	/** Parts that answered the other way than they last counted, and when that began. */
	turning: Partial<Record<StatusPart, number>>;
	/** Newest first, as all the lists here. */
	problems: Problem[];
	maintenance: PlannedWork[];
	/** When no check ran, so nobody knows how things were. */
	unknown: Span[];
}

export interface StatusCheck {
	at: number;
	/** The parts that didn't answer. */
	failed: readonly StatusPart[];
	/** The site is closed on purpose now; null when nobody could say, which leaves it as it was. */
	maintenance?: { message?: string } | null;
}

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;
/** How far back the page looks. */
export const STATUS_DAYS = 90;
/** Checks come every minute, so a longer silence than this means none ran. */
export const SILENT_AFTER = 5 * MINUTE;
/** Trouble that comes back this soon is the same trouble. */
const SAME_PROBLEM = 10 * MINUTE;
/** A day longer than the page looks back, whatever time zone its days are in. */
const KEPT = (STATUS_DAYS + 2) * DAY;

/** The parts that count as down now. */
export const downNow = (record: StatusRecord): StatusPart[] =>
	STATUS_PARTS.filter((part) =>
		record.problems.some(({ down }) => down.some((each) => each.part === part && !each.to))
	);

/** The record after one more check. A part turns only on its second answer in a row, from its first. */
export function afterCheck(before: StatusRecord | undefined, check: StatusCheck): StatusRecord {
	const { at, failed } = check;
	const record: StatusRecord = before
		? structuredClone(before)
		: { since: at, checkedAt: at, turning: {}, problems: [], maintenance: [], unknown: [] };
	if (at < record.checkedAt) return record;

	if (at - record.checkedAt > SILENT_AFTER) {
		record.unknown.unshift({ from: record.checkedAt, to: at });
		record.turning = {};
	}
	record.checkedAt = at;

	const work = record.maintenance[0];
	const open = work && !work.to ? work : undefined;
	const closed = check.maintenance === null ? open : check.maintenance;
	if (closed && open) {
		if (closed.message) open.message = closed.message;
	} else if (closed) {
		record.maintenance.unshift({ from: at, ...(closed.message && { message: closed.message }) });
	} else if (open) {
		open.to = at;
	}

	const down = downNow(record);
	for (const part of STATUS_PARTS) {
		const fails = failed.includes(part);
		const was = down.includes(part);
		// What stops while the site is closed on purpose is part of the work.
		if (fails === was || (fails && closed)) {
			delete record.turning[part];
			continue;
		}
		const from = record.turning[part];
		if (from === undefined) {
			record.turning[part] = at;
			continue;
		}
		delete record.turning[part];
		if (fails) goesDown(record, part, from);
		else comesBack(record, part, from);
	}

	const old = ({ to }: Span) => to === undefined || to > at - KEPT;
	record.problems = record.problems.filter(old);
	record.maintenance = record.maintenance.filter(old);
	record.unknown = record.unknown.filter(old);
	return record;
}

/** The record with `change` made at `now`; undefined when that problem isn't kept. */
export function changeProblem(
	before: StatusRecord,
	{ problem: from, title, note, remove }: ProblemChange,
	now: number
): StatusRecord | undefined {
	const record = structuredClone(before);
	const problem = record.problems.find((each) => each.from === from);
	if (!problem) return undefined;
	if (title) problem.title = title;
	else if (title === '') delete problem.title;
	const notes = (problem.notes ?? []).filter(({ at }) => at !== remove);
	problem.notes = note ? [{ at: now, text: note }, ...notes] : notes;
	return record;
}

function goesDown(record: StatusRecord, part: StatusPart, from: number): void {
	const last = record.problems[0];
	if (last && (last.to === undefined || from - last.to <= SAME_PROBLEM)) {
		delete last.to;
		last.down.unshift({ part, from });
	} else {
		record.problems.unshift({ from, down: [{ part, from }] });
	}
}

function comesBack(record: StatusRecord, part: StatusPart, at: number): void {
	for (const problem of record.problems) {
		const ended = problem.down.find((each) => each.part === part && !each.to);
		if (!ended) continue;
		ended.to = at;
		if (problem.down.every(({ to }) => to))
			problem.to = Math.max(...problem.down.map((d) => d.to!));
	}
}

type Stretch = [from: number, to: number];

/** Spans as stretches inside `window`, joined where they touch, oldest first. */
function within(spans: readonly Span[], [start, end]: Stretch): Stretch[] {
	const joined: Stretch[] = [];
	for (const { from, to = end } of [...spans].sort((a, b) => a.from - b.from)) {
		const [a, b] = [Math.max(from, start), Math.min(to, end)];
		if (b <= a) continue;
		const last = joined.at(-1);
		if (last && a <= last[1]) last[1] = Math.max(last[1], b);
		else joined.push([a, b]);
	}
	return joined;
}

const lengthOf = (stretches: readonly Stretch[]): number =>
	stretches.reduce((sum, [from, to]) => sum + to - from, 0);

/** How long `spans` lasted inside `window`, leaving out what `except` covers. */
function lasted(spans: readonly Span[], window: Stretch, except: readonly Span[]): number {
	const both = lengthOf(within([...spans, ...except], window));
	return both - lengthOf(within(except, window));
}

/** How a day went for one part; `none` when it wasn't checked for most of it. */
export type DayState = 'ok' | 'some' | 'bad' | 'planned' | 'none';

export interface DayReport {
	state: DayState;
	/** How long it was down, planned work left out. */
	lost: number;
	/** As a part's `uptime`, for this day. */
	uptime?: number;
}

export interface PartReport {
	part: StatusPart;
	down: boolean;
	/** One a day, oldest first. */
	days: DayReport[];
	/** The part of the checked time it worked, out of 1, planned work left out; none checked yet. */
	uptime?: number;
}

/** Each part's days, given when each day starts, oldest first, and its uptime over all of them. */
export function partReports(record: StatusRecord, dayStarts: readonly number[]): PartReport[] {
	const { since, checkedAt, maintenance, unknown } = record;
	const leftOut = [...maintenance, ...unknown];
	const checked = { from: since, to: checkedAt };
	const down = downNow(record);
	return STATUS_PARTS.map((part) => {
		const downs = record.problems.flatMap((p) => p.down.filter((each) => each.part === part));
		const uptimeIn = (window: Stretch): Pick<PartReport, 'uptime'> => {
			const total = lasted([checked], window, leftOut);
			return total > 0 ? { uptime: 1 - lasted(downs, window, leftOut) / total } : {};
		};
		const days = dayStarts.map((start, index): DayReport => {
			const day: Stretch = [
				Math.max(start, since),
				Math.min(dayStarts[index + 1] ?? checkedAt, checkedAt)
			];
			// Today, before its first check.
			if (day[1] <= day[0]) return { state: start > since ? 'ok' : 'none', lost: 0 };
			const lost = lasted(downs, day, leftOut);
			const mostlyUnknown = lengthOf(within(unknown, day)) * 2 > day[1] - day[0];
			const state = lost
				? lost >= HOUR
					? 'bad'
					: 'some'
				: within(maintenance, day).length
					? 'planned'
					: mostlyUnknown
						? 'none'
						: 'ok';
			return { state, lost, ...uptimeIn(day) };
		});
		return {
			part,
			down: down.includes(part),
			days,
			...uptimeIn([Math.max(dayStarts[0], since), checkedAt])
		};
	});
}
