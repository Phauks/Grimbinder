import { describe, expect, it } from 'vitest';
import { nameFromListing, scriptJsonName, withScriptName } from './script-names.ts';

describe('script names from listings', () => {
	it('takes the listing’s name when the script names itself nothing', () => {
		const json = [{ id: 'bookkeeper' }, { id: 'outlaw' }];
		expect(scriptJsonName(nameFromListing(json, 'Harold Holt’s Revenge'))).toBe(
			'Harold Holt’s Revenge'
		);
		// A _meta without a name keeps its other fields.
		const meta = [{ id: '_meta', author: 'Zets' }, 'outlaw'];
		expect(nameFromListing(meta, ' Quick  Maths ')).toEqual([
			{ id: '_meta', author: 'Zets', name: 'Quick Maths' },
			'outlaw'
		]);
	});

	it('takes the listing’s capitals for the same words, but never other words', () => {
		const json = [{ id: '_meta', name: 'one in one out' }, 'outlaw'];
		expect(scriptJsonName(nameFromListing(json, 'One In One Out'))).toBe('One In One Out');
		const versioned = [{ id: '_meta', name: 'Devout Theists v6' }, 'outlaw'];
		expect(nameFromListing(versioned, 'Devout Theists')).toEqual(versioned);
		expect(nameFromListing(json, undefined)).toEqual(json);
	});

	it('adds a _meta when a script has none', () => {
		expect(withScriptName(['outlaw'], 'A')).toEqual([{ id: '_meta', name: 'A' }, 'outlaw']);
	});
});
