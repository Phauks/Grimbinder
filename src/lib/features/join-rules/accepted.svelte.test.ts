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

	it('asks once about a slow game, and again when someone else may come to run it', () => {
		const slow = { slow: true } as const;
		expect(termsToAgree('ABCDEF', slow)).toBe(true);
		acceptRoomRules('ABCDEF', slow);
		expect(termsToAgree('ABCDEF', slow)).toBe(false);
		expect(termsToAgree('ABCDEF', { ...slow, standIn: true })).toBe(true);
		acceptRoomRules('ABCDEF', { ...slow, standIn: true });
		expect(termsToAgree('ABCDEF', { ...slow, standIn: true })).toBe(false);
		// Rooms joined since for an evening's game don't push it out.
		for (let i = 0; i < 40; i++) acceptRoomRules(`QUICK${i}`, { recorded: true });
		expect(termsToAgree('ABCDEF', slow)).toBe(false);
	});
});
