import { describe, expect, it } from 'vitest';
import {
	LOAD_SETTINGS,
	parseLoadPeriod,
	parseLoadSettings,
	type LoadFigures,
	type LoadPart
} from './load-protocol.ts';
import { afterCheck, FINE_CHECKS, problemsIn, siteTotals } from './load-warnings.ts';

const games: LoadPart = {
	part: 'games',
	requests: 400,
	own: 0,
	failed: 0,
	usualMs: 80,
	slowMs: 370
};
const quiet: LoadFigures = {
	bars: [
		{ at: '2026-12-27T20:00:00Z', requests: 300, own: 0, failed: 0, refused: 2, slowMs: 480 },
		{ at: '2026-12-27T20:05:00Z', requests: 200, own: 0, failed: 0, refused: 0, slowMs: 460 }
	],
	slowMs: 470,
	parts: [games],
	busiest: { part: 'accounts', perSecond: 5 },
	memory: { part: 'workshop', mb: 28 },
	month: { requests: { all: 7_700_000, app: 58_000 }, writes: { all: 16_000, app: 16_000 } }
};
const kinds = (figures: Partial<LoadFigures>, settings = LOAD_SETTINGS) =>
	problemsIn({ ...quiet, ...figures }, settings).map(({ kind }) => kind);

describe('what is worth a warning', () => {
	it('is nothing on a quiet day', () => {
		expect(problemsIn(quiet, LOAD_SETTINGS)).toEqual([]);
		expect(siteTotals(quiet)).toEqual({
			requests: 500,
			own: 0,
			failed: 0,
			refused: 2,
			slowMs: 470
		});
	});

	it('is a slow part, or the website when no part is to blame', () => {
		expect(problemsIn({ ...quiet, slowMs: 2500 }, LOAD_SETTINGS)).toEqual([
			{ kind: 'slow', slowMs: 2500 }
		]);
		const slow = { ...games, slowMs: 3000 };
		expect(problemsIn({ ...quiet, slowMs: 2500, parts: [slow] }, LOAD_SETTINGS)).toEqual([
			{ kind: 'slow', part: 'games', slowMs: 3000 }
		]);
		expect(kinds({ slowMs: 2500 }, { ...LOAD_SETTINGS, slowMs: 5000 })).toEqual([]);
	});

	it('is a part that fails too often, never a request or two', () => {
		expect(kinds({ parts: [{ ...games, failed: 4 }] })).toEqual([]);
		expect(problemsIn({ ...quiet, parts: [{ ...games, failed: 5 }] }, LOAD_SETTINGS)).toEqual([
			{ kind: 'failing', part: 'games', failed: 5, requests: 400 }
		]);
		const often = { ...LOAD_SETTINGS, failsIn: 1000 } as const;
		expect(kinds({ parts: [{ ...games, failed: 2 }] }, often)).toEqual([]);
		expect(kinds({ parts: [{ ...games, failed: 3 }] }, often)).toEqual(['failing']);
	});

	it('says nothing about too few answers', () => {
		const few = { ...games, requests: 40, own: 0, failed: 20, slowMs: 9000 };
		const bars = [{ at: '2026-12-27T20:00:00Z', requests: 40, own: 0, failed: 20, refused: 0 }];
		expect(kinds({ parts: [few], bars, slowMs: 9000 })).toEqual([]);
	});

	it('is a limit that is close', () => {
		expect(kinds({ busiest: { part: 'games', perSecond: 799 } })).toEqual([]);
		expect(kinds({ busiest: { part: 'games', perSecond: 800 } })).toEqual(['busiest']);
		expect(kinds({ memory: { part: 'games', mb: 110 } })).toEqual(['memory']);
		const month = { requests: { all: 9e6, app: 1 }, writes: { all: 153e6, app: 1 } };
		expect(kinds({ month })).toEqual(['month-requests', 'month-writes']);
	});
});

describe('from one check to the next', () => {
	const slow = { kind: 'slow', part: 'games', slowMs: 3000 } as const;

	it('starts once, keeps its start, and is over after a few checks without it', () => {
		const first = afterCheck([], [slow], 1000);
		expect(first.started).toEqual([{ ...slow, since: 1000 }]);
		const worse = afterCheck(first.open, [{ ...slow, slowMs: 4000 }], 2000);
		expect(worse).toEqual({
			open: [{ ...slow, slowMs: 4000, since: 1000 }],
			started: [],
			over: []
		});
		let now = worse;
		for (let i = 1; i < FINE_CHECKS; i++) {
			now = afterCheck(now.open, [], 3000);
			expect(now.over).toEqual([]);
			expect(now.open).toHaveLength(1);
		}
		now = afterCheck(now.open, [], 4000);
		expect(now.over).toMatchObject([{ kind: 'slow', since: 1000 }]);
		expect(now.open).toEqual([]);
	});

	it('goes on when the problem comes straight back', () => {
		const { open } = afterCheck([{ ...slow, since: 1000 }], [], 2000);
		expect(afterCheck(open, [slow], 3000)).toEqual({
			open: [{ ...slow, since: 1000 }],
			started: [],
			over: []
		});
	});
});

it('reads only what the app sends', () => {
	expect(parseLoadPeriod({ period: 'week' })).toBe('week');
	expect(parseLoadPeriod({ period: 'year' })).toBeUndefined();
	expect(parseLoadSettings({ ...LOAD_SETTINGS, extra: 1 })).toEqual(LOAD_SETTINGS);
	expect(parseLoadSettings({ ...LOAD_SETTINGS, slowMs: 3000 })).toBeUndefined();
	expect(parseLoadSettings({ ...LOAD_SETTINGS, on: 1 })).toBeUndefined();
	expect(parseLoadSettings(null)).toBeUndefined();
});
