import { describe, expect, it } from 'vitest';
import {
	afterCheck,
	changeProblem,
	DAY,
	downNow,
	HOUR,
	MINUTE,
	partReports,
	STATUS_PARTS,
	type DayState,
	type StatusCheck,
	type StatusPart,
	type StatusRecord
} from './status.ts';

const START = Date.UTC(2026, 11, 1);

/** Checks once a minute, from the last check on, each as `check` says. */
function run(
	record: StatusRecord | undefined,
	minutes: number,
	failed: StatusPart[] = [],
	maintenance?: StatusCheck['maintenance']
): StatusRecord {
	let now = record;
	for (let n = 0; n < minutes; n++) {
		now = afterCheck(now, { at: now ? now.checkedAt + MINUTE : START, failed, maintenance });
	}
	return now!;
}
const at = (minute: number) => START + minute * MINUTE;

describe('a problem', () => {
	it('is posted on the second failed check, from the first', () => {
		const once = run(run(undefined, 5), 1, ['rooms']);
		expect([downNow(once), once.problems]).toEqual([[], []]);
		const twice = run(once, 1, ['rooms']);
		expect(downNow(twice)).toEqual(['rooms']);
		expect(twice.problems).toEqual([{ from: at(5), down: [{ part: 'rooms', from: at(5) }] }]);
	});

	it('is never posted for one check that failed alone', () => {
		const record = run(run(run(undefined, 5), 1, ['site']), 5);
		expect([record.problems, record.turning]).toEqual([[], {}]);
	});

	it('is over at the first of two good checks', () => {
		const down = run(run(undefined, 5), 10, ['rooms']);
		const once = run(down, 1);
		expect(downNow(once)).toEqual(['rooms']);
		const [problem] = run(once, 1).problems;
		expect(problem).toMatchObject({ from: at(5), to: at(15) });
	});

	it('takes in the other parts that go down with it, and ends with the last', () => {
		let record = run(run(undefined, 5), 5, ['rooms']);
		record = run(record, 5, ['rooms', 'calls']);
		record = run(record, 5, ['calls']);
		expect(downNow(record)).toEqual(['calls']);
		expect(record.problems[0].to).toBeUndefined();
		record = run(record, 5);
		expect(record.problems).toHaveLength(1);
		expect(record.problems[0].to).toBe(at(20));
	});

	it('goes on when the trouble is soon back, and is a new one later', () => {
		const first = run(run(undefined, 5), 5, ['rooms']);
		const soon = run(run(first, 5), 5, ['rooms']);
		expect(soon.problems).toHaveLength(1);
		expect(soon.problems[0]).toMatchObject({ from: at(5), down: [{}, {}] });
		const later = run(run(soon, 30), 5, ['rooms']);
		expect(later.problems).toHaveLength(2);
	});

	it('is forgotten once the page no longer looks that far back', () => {
		const record = run(run(run(undefined, 5), 5, ['rooms']), 5);
		const later = afterCheck(record, { at: record.checkedAt + 93 * DAY, failed: [] });
		expect(later.problems).toEqual([]);
	});
});

describe('what an admin writes about a problem', () => {
	const before = run(run(run(undefined, 5), 5, ['rooms']), 5);
	const problem = at(5);

	it('is kept with it, the newest note first', () => {
		const one = changeProblem(before, { problem, title: 'Rooms fell over', note: 'Looking' }, 1)!;
		const two = changeProblem(one, { problem, note: 'Fixed' }, 2)!;
		expect(two.problems[0]).toMatchObject({
			title: 'Rooms fell over',
			notes: [
				{ at: 2, text: 'Fixed' },
				{ at: 1, text: 'Looking' }
			]
		});
		const less = changeProblem(two, { problem, title: '', remove: 1 }, 3)!;
		expect(less.problems[0].title).toBeUndefined();
		expect(less.problems[0].notes).toEqual([{ at: 2, text: 'Fixed' }]);
	});

	it('needs a problem that is kept', () => {
		expect(changeProblem(before, { problem: 7, note: 'Lost' }, 1)).toBeUndefined();
	});
});

describe('maintenance', () => {
	it('is kept with its message, and posts no problem', () => {
		const record = run(run(run(undefined, 5), 20, ['site', 'rooms'], { message: 'Moving' }), 5);
		expect(record.problems).toEqual([]);
		expect(record.maintenance).toEqual([{ from: at(5), to: at(25), message: 'Moving' }]);
	});

	it('goes on as it was while the server has no answer', () => {
		const closed = run(run(undefined, 5), 5, [], { message: 'Moving' });
		const silent = run(closed, 5, ['site', 'rooms'], null);
		expect([silent.problems, silent.maintenance]).toEqual([[], closed.maintenance]);
		expect(downNow(run(run(undefined, 5), 5, ['rooms'], null))).toEqual(['rooms']);
	});
});

describe('the report', () => {
	const days = (count: number) => Array.from({ length: count }, (_, n) => START + n * DAY);
	const of = (record: StatusRecord, part: StatusPart, count = 1) =>
		partReports(record, days(count)).find((each) => each.part === part)!;
	const states = (...each: DayState[]) => each.map((state) => ({ state }));

	it('counts the time each part was down', () => {
		const record = run(run(run(undefined, 101), 10, ['rooms']), 90);
		expect(of(record, 'site')).toMatchObject({ down: false, days: states('ok'), uptime: 1 });
		expect(of(record, 'rooms')).toMatchObject({
			down: false,
			days: [{ state: 'some', lost: 10 * MINUTE, uptime: 0.95 }],
			uptime: 0.95
		});
		expect(partReports(record, days(1)).map(({ part }) => part)).toEqual([...STATUS_PARTS]);
	});

	it('marks a day with an hour down', () => {
		expect(of(run(run(undefined, 5), 61, ['calls']), 'calls')).toMatchObject({
			down: true,
			days: states('bad')
		});
	});

	it('leaves planned work out of the uptime', () => {
		const record = run(run(run(undefined, 5), 60, ['site'], {}), 60);
		expect(of(record, 'site')).toMatchObject({ days: states('planned'), uptime: 1 });
	});

	it("says a day wasn't checked before the first check, or when none ran", () => {
		const record = run(undefined, 5);
		const before = partReports(record, [START - DAY, START])[0];
		expect(before.days).toMatchObject(states('none', 'ok'));

		const silent = afterCheck(record, { at: START + 3 * DAY + HOUR, failed: [] });
		expect(silent.unknown).toEqual([{ from: at(4), to: START + 3 * DAY + HOUR }]);
		expect(of(silent, 'site', 4)).toMatchObject({
			days: states('none', 'none', 'none', 'none'),
			uptime: 1
		});
	});

	it('has no uptime before there is anything to go by', () => {
		expect(of(run(undefined, 1), 'site').uptime).toBeUndefined();
	});
});
