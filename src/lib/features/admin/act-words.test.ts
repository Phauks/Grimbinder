import { describe, expect, it } from 'vitest';
import { whyWords } from './act-words.ts';

describe('why, in the admin log', () => {
	const line = { at: 0, admin: 'an-admin' };

	it('is the words of thanks alone for Pro given free, which no rule is behind', () => {
		expect(whyWords({ ...line, action: 'give-pro', reason: 'Testing' })).toBe('Testing');
		expect(whyWords({ ...line, action: 'give-group', reason: 'Testing' })).toBe('Testing');
	});

	it('is the rule, and what happened, for the rest', () => {
		const why = whyWords({ ...line, action: 'suspend', rule: 'asked', reason: 'By email' });
		expect(why).toMatch(/.+: By email$/);
		expect(whyWords({ ...line, action: 'lift' })).toBe('None');
	});
});
