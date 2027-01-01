import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noteAccount, noteMoment, noteOpened, readRecord, turnSurveys } from './moments.ts';
import { surveySwitch } from './survey-switch.svelte.ts';

const items = new Map<string, string>();
beforeEach(() => {
	items.clear();
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => void items.set(key, value),
		removeItem: (key: string) => void items.delete(key)
	});
	surveySwitch.set(true);
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('what a device notes for surveys', () => {
	it('is what someone did, and how often', () => {
		noteMoment('finished');
		noteMoment('finished');
		expect(readRecord().moments.finished?.count).toBe(2);
	});

	it('goes when surveys are turned off, and nothing is noted until they are back on', () => {
		noteMoment('finished');
		turnSurveys(false);
		expect(readRecord().moments).toEqual({});
		const kept = [...items];
		noteOpened();
		noteMoment('finished');
		noteAccount(Date.now());
		expect([...items]).toEqual(kept);

		turnSurveys(true);
		noteMoment('finished');
		expect(readRecord().moments.finished?.count).toBe(1);
	});

	it('stops here too when they are turned off in another tab', () => {
		items.set('grim-games:surveys-off:v1', 'off');
		noteMoment('finished');
		expect(readRecord().moments).toEqual({});
	});

	it('doesn’t take the time they were off for being away', () => {
		vi.useFakeTimers();
		noteOpened();
		turnSurveys(false);
		vi.advanceTimersByTime(60 * 24 * 60 * 60 * 1000);
		turnSurveys(true);
		noteOpened();
		expect(readRecord().moments).toEqual({});
	});
});
