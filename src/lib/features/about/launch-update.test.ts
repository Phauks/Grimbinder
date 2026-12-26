import { describe, expect, it } from 'vitest';
import { isOpening, launchStep } from './launch-update.svelte.ts';

// Trevor (2026-12-23): the app waits for an update as it opens.
describe('what the launch does as the update check goes on', () => {
	it('never waits for the check itself, or when there is nothing new', () => {
		for (const result of ['idle', 'checking', 'current', 'failed', 'unsupported'] as const)
			expect(launchStep(result, false, false)).toBe('wait');
	});

	it('covers the page while a build downloads, then takes it', () => {
		expect(launchStep('downloading', false, false)).toBe('cover');
		expect(launchStep('downloading', false, true)).toBe('cover');
		expect(launchStep('ready', false, true)).toBe('take');
		expect(launchStep('idle', true, false)).toBe('take');
	});

	it('opens the app when the download fails', () => {
		expect(launchStep('failed', false, true)).toBe('open');
		expect(launchStep('current', false, true)).toBe('open');
	});
});

// Trevor (2026-12-26): "I am opening the PWA and don't get the update screen." A phone can restore
// the app's tab, with its storage, instead of starting it afresh.
describe('which page loads are the app opening', () => {
	it('counts the first one and a restore after a while away, not a reload', () => {
		expect(isOpening(null, 100_000)).toBe(true);
		expect(isOpening('1', 100_000)).toBe(false);
		expect(isOpening('95000', 100_000)).toBe(false);
		expect(isOpening('60000', 100_000)).toBe(true);
	});
});
