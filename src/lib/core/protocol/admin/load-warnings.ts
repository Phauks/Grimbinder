/**
 * When the server's load is worth a warning (load-protocol.ts), and which warnings start and end
 * from one check to the next. The Load tab shows them and the server emails them
 * (worker/load-check.ts).
 */
import {
	MONTH_REQUESTS,
	MONTH_WRITES,
	STORE_MEMORY_MB,
	STORE_REQUESTS_A_SECOND,
	type LoadFigures,
	type LoadPartId,
	type LoadSettings
} from './load-protocol.ts';

/** The limits that come close: of one store at a time, and of the whole account in a month. */
export type LoadLimit = 'busiest' | 'memory' | 'month-requests' | 'month-writes';

export type LoadProblem =
	/** `part` when one part is, and none when it is the website as a whole. */
	| { kind: 'slow'; part?: LoadPartId; slowMs: number }
	| { kind: 'failing'; part?: LoadPartId; failed: number; requests: number }
	| { kind: LoadLimit; part?: LoadPartId; have: number; of: number };

export type LoadWarning = LoadProblem & {
	/** When a check first found it. */
	since: number;
	/** How many checks in a row have found nothing wrong since. */
	fine?: number;
};

/** With fewer answers than this, one slow or failed one says nothing about the server. */
export const ENOUGH_REQUESTS = 50;
/** An update restarts the rooms, and a request or two is lost each time. */
const ENOUGH_FAILED = 3;
/** Checks in a row without the problem before it counts as over, so it doesn't come and go. */
export const FINE_CHECKS = 2;

interface Counted {
	requests: number;
	failed: number;
	slowMs?: number;
}

const tooSlow = ({ requests, slowMs = 0 }: Counted, settings: LoadSettings) =>
	requests >= ENOUGH_REQUESTS && slowMs > settings.slowMs;

const failsTooOften = ({ requests, failed }: Counted, settings: LoadSettings) =>
	requests >= ENOUGH_REQUESTS && failed >= ENOUGH_FAILED && failed * settings.failsIn > requests;

/** The whole website's answers. */
export function siteTotals({ bars, slowMs }: LoadFigures): Counted & {
	own: number;
	refused: number;
} {
	const sum = (key: 'requests' | 'own' | 'failed' | 'refused') =>
		bars.reduce((total, bar) => total + bar[key], 0);
	return {
		requests: sum('requests'),
		own: sum('own'),
		failed: sum('failed'),
		refused: sum('refused'),
		...(slowMs !== undefined && { slowMs })
	};
}

/** Which of these is slow, and which fails: what the Load tab marks. */
export const troubleOf = (counted: Counted, settings: LoadSettings) => ({
	slow: tooSlow(counted, settings),
	failing: failsTooOften(counted, settings)
});

/** Each limit with how much of it is used. */
export function limitsOf({ busiest, memory, month }: LoadFigures): {
	kind: LoadLimit;
	part?: LoadPartId;
	have: number;
	of: number;
}[] {
	return [
		{
			kind: 'busiest',
			...(busiest && { part: busiest.part }),
			have: busiest?.perSecond ?? 0,
			of: STORE_REQUESTS_A_SECOND
		},
		{
			kind: 'memory',
			...(memory && { part: memory.part }),
			have: memory?.mb ?? 0,
			of: STORE_MEMORY_MB
		},
		{ kind: 'month-requests', have: month.requests.all, of: MONTH_REQUESTS },
		{ kind: 'month-writes', have: month.writes.all, of: MONTH_WRITES }
	];
}

export const isClose = ({ have, of }: { have: number; of: number }, settings: LoadSettings) =>
	have * 100 >= of * settings.limitPercent;

/** What is wrong in these figures: one of each kind at most. */
export function problemsIn(figures: LoadFigures, settings: LoadSettings): LoadProblem[] {
	const problems: LoadProblem[] = [];
	const site = siteTotals(figures);
	const [slowest] = figures.parts
		.filter((part) => tooSlow(part, settings))
		.sort((a, b) => (b.slowMs ?? 0) - (a.slowMs ?? 0));
	if (slowest) problems.push({ kind: 'slow', part: slowest.part, slowMs: slowest.slowMs ?? 0 });
	else if (tooSlow(site, settings)) problems.push({ kind: 'slow', slowMs: site.slowMs ?? 0 });

	const [failing] = figures.parts
		.filter((part) => failsTooOften(part, settings))
		.sort((a, b) => b.failed / b.requests - a.failed / a.requests);
	if (failing) {
		const { part, failed, requests } = failing;
		problems.push({ kind: 'failing', part, failed, requests });
	} else if (failsTooOften(site, settings)) {
		problems.push({ kind: 'failing', failed: site.failed, requests: site.requests });
	}
	return [...problems, ...limitsOf(figures).filter((limit) => isClose(limit, settings))];
}

/** A month's allowance only empties when the next month starts, so nobody waits for it to end. */
export const isMonthly = ({ kind }: LoadProblem) =>
	kind === 'month-requests' || kind === 'month-writes';

/** The warnings after a check that found `problems`, and which of them are new or over. */
export function afterCheck(
	open: readonly LoadWarning[],
	problems: readonly LoadProblem[],
	now: number
): { open: LoadWarning[]; started: LoadWarning[]; over: LoadWarning[] } {
	const started: LoadWarning[] = [];
	const over: LoadWarning[] = [];
	const still: LoadWarning[] = [];
	for (const problem of problems) {
		const before = open.find(({ kind }) => kind === problem.kind);
		const warning = { ...problem, since: before?.since ?? now };
		if (!before) started.push(warning);
		still.push(warning);
	}
	for (const before of open) {
		if (problems.some(({ kind }) => kind === before.kind)) continue;
		const fine = (before.fine ?? 0) + 1;
		if (fine >= FINE_CHECKS) over.push(before);
		else still.push({ ...before, fine });
	}
	return { open: still, started, over };
}
