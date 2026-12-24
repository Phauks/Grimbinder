import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { preferences } from '#lib/ui/preferences.svelte.ts';
import { toast, toaster } from './toaster.ts';

const showing = () => toaster.getVisibleToasts().map(({ title, duration }) => [title, duration]);

describe('Keep messages until closed', () => {
	beforeEach(() => toaster.remove());
	afterEach(() => preferences.update({ keepMessages: false }));

	it('is off by default: a message goes by itself', () => {
		toast('One');
		expect(showing()).toEqual([['One', 3000]]);
	});

	it('keeps the three newest, so a new one never waits unseen', () => {
		preferences.update({ keepMessages: true });
		for (const title of ['One', 'Two', 'Three', 'Four']) toast(title);
		expect(showing()).toEqual([
			['Four', Infinity],
			['Three', Infinity],
			['Two', Infinity]
		]);
	});
});
