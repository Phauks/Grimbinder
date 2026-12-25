import { describe, expect, it } from 'vitest';
import {
	acceptedRoomRules,
	acceptRoomRules,
	forgetRoomRules,
	termsToAgree
} from './accepted.svelte.ts';

const rules = { text: 'Be kind.', at: 100 };

describe('what a device agreed to before joining a room', () => {
	it('asks again when the rules changed, and once for a recorded game', () => {
		forgetRoomRules('ABCDEF');
		expect(termsToAgree('ABCDEF', { rules })).toBe(true);
		expect(termsToAgree('ABCDEF', { recorded: true })).toBe(true);
		expect(termsToAgree('ABCDEF', undefined)).toBe(false);

		acceptRoomRules('ABCDEF', { rules });
		expect(termsToAgree('ABCDEF', { rules })).toBe(false);
		expect(termsToAgree('ABCDEF', { rules: { ...rules, at: 200 } })).toBe(true);
		// Rules accepted before the game said it is recorded are not a yes to that.
		expect(termsToAgree('ABCDEF', { rules, recorded: true })).toBe(true);

		acceptRoomRules('ABCDEF', { recorded: true });
		expect(termsToAgree('ABCDEF', { recorded: true })).toBe(false);
		expect(acceptedRoomRules('ABCDEF')?.rules).toBeUndefined();
		forgetRoomRules('ABCDEF');
		expect(acceptedRoomRules('ABCDEF')).toBeUndefined();
	});
});
