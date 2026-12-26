import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { codeName, ShaderGuard } from './shader-guard.svelte.ts';

const KEY = 'grim-games:shaders-stopped:v1';
const stored = () =>
	JSON.parse(localStorage.getItem(KEY) ?? '{}') as { stopped: string[]; trying: string[] };

beforeEach(() => {
	localStorage.removeItem(KEY);
	vi.useFakeTimers();
});
afterEach(() => {
	localStorage.removeItem(KEY);
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('which shaders a device draws', () => {
	it('leaves out one that never got through its first moment, from the next start on', () => {
		const guard = new ShaderGuard();
		expect(guard.draws('a')).toBe(true);
		guard.start('a');
		// The app went down here: a new start finds the mark still there.
		const next = new ShaderGuard();
		expect(next.draws('a')).toBe(false);
		expect(next.draws('a', true)).toBe(false);
		expect(next.draws('b')).toBe(true);
		expect(stored()).toEqual({ stopped: [codeName('a')], trying: [] });
	});

	it('trusts one that drew for a moment, or was put away', () => {
		const guard = new ShaderGuard();
		guard.start('a');
		vi.advanceTimersByTime(2000);
		guard.start('b')();
		const next = new ShaderGuard();
		expect([next.draws('a'), next.draws('b')]).toEqual([true, true]);
	});

	it('blames a lost graphics card on what had just started, and can try again', () => {
		const guard = new ShaderGuard();
		guard.start('old');
		vi.advanceTimersByTime(60_000);
		guard.start('new');
		guard.lost();
		expect([guard.draws('old'), guard.draws('new')]).toEqual([true, false]);
		guard.retry();
		expect(guard.draws('new')).toBe(true);
	});

	it('blames nothing while the app is out of sight', () => {
		const guard = new ShaderGuard();
		guard.start('a');
		vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
		guard.lost();
		expect(guard.draws('a')).toBe(true);
	});
});
