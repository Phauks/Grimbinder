import { describe, expect, it } from 'vitest';
import { launchStep } from './launch-update.svelte.ts';

// Trevor (2026-12-23): the app waits for an update as it opens, 5 seconds at most.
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
