import { describe, expect, it } from 'vitest';
import { keepTabs } from './kept-tabs.ts';

describe('keepTabs', () => {
	it('keeps a tab that goes, as not here, and has it back in its place', () => {
		const keep = keepTabs<'chat' | 'call' | 'notes'>();
		expect(keep(['chat', 'call'])).toEqual([
			{ value: 'chat', here: true },
			{ value: 'call', here: true }
		]);
		expect(keep(['call', 'notes'])).toEqual([
			{ value: 'chat', here: false },
			{ value: 'call', here: true },
			{ value: 'notes', here: true }
		]);
		expect(keep(['chat', 'call']).map((tab) => tab.here)).toEqual([true, true, false]);
	});
});
