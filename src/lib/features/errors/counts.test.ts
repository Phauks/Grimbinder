import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { countsSwitch } from './counts-switch.svelte.ts';
import { countGame } from './counts.ts';
import { parseAppCount, placeOf } from '#lib/core/protocol/errors/counts-protocol.ts';
import { errorLog, reportError } from './report.svelte.ts';

const sent = () =>
	vi.mocked(fetch).mock.calls.map(([path, init]) => ({
		path,
		credentials: init?.credentials,
		body: JSON.parse(String(init?.body)) as Record<string, unknown>
	}));

beforeEach(() => {
	vi.stubEnv('DEV', false);
	vi.spyOn(console, 'error').mockImplementation(() => {});
	vi.stubGlobal(
		'fetch',
		vi.fn(async () => new Response(null, { status: 204 }))
	);
});
afterEach(() => {
	errorLog.clear();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

it('counts an error once a visit, with no message, page or cookie', async () => {
	const error = new TypeError('Sam is the Outlaw');
	error.stack = 'at pick (src/lib/features/grimoire/Board.svelte:212:9)';
	reportError(error, { area: 'grimoire' });
	reportError(error, { area: 'grimoire' });
	await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
	const counts = sent();
	expect(counts).toHaveLength(1);
	expect(counts[0]).toMatchObject({ path: '/api/counts', credentials: 'omit' });
	expect(counts[0].body).toEqual({
		kind: 'error',
		build: counts[0].body.build,
		error: {
			area: 'grimoire',
			name: 'TypeError',
			place: 'src/lib/features/grimoire/Board.svelte:212',
			handled: true
		}
	});
	expect(parseAppCount(counts[0].body)).toEqual(counts[0].body);
});

it('counts nothing offline', () => {
	vi.stubGlobal('navigator', { onLine: false });
	countGame('game-started');
	expect(fetch).not.toHaveBeenCalled();
});

it('counts nothing in a browser driven by a program', () => {
	vi.stubGlobal('navigator', { onLine: true, webdriver: true });
	countGame('game-started');
	expect(fetch).not.toHaveBeenCalled();
});

it('counts nothing once turned off, until it is on again', () => {
	countsSwitch.set(false);
	countGame('game-started');
	expect(fetch).not.toHaveBeenCalled();
	countsSwitch.set(true);
	countGame('game-started');
	expect(sent().map((count) => count.body.kind)).toEqual(['game-started']);
});

it('names only a line of our own code', () => {
	expect(placeOf('at x (node_modules/svelte/a.js:1:2)\nat y (src/lib/ui/fetch.ts:41:3)')).toBe(
		'src/lib/ui/fetch.ts:41'
	);
	expect(placeOf('at x (https://example.com/a.js:1:2)')).toBe('');
	expect(placeOf(undefined)).toBe('');
});
