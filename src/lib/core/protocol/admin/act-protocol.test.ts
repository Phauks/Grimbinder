import { describe, expect, it } from 'vitest';
import { randomAccountId } from '#lib/core/protocol/account/account-id.ts';
import { MAX_REASON, parseAct } from './act-protocol.ts';

const account = randomAccountId();
const broke = { rule: 'spam', reason: ' Sent adverts. ' };

describe('what an admin asks to be done', () => {
	it('needs its target, a rule and what happened', () => {
		expect(parseAct({ action: 'clear-profile', account, ...broke })).toEqual({
			action: 'clear-profile',
			account,
			rule: 'spam',
			reason: 'Sent adverts.'
		});
		for (const bad of [
			{ action: 'clear-profile', ...broke },
			{ action: 'clear-profile', account },
			{ action: 'clear-profile', account, rule: 'spam', reason: ' ' },
			{ action: 'clear-profile', account, rule: 'spam', reason: 'x'.repeat(MAX_REASON + 1) },
			{ action: 'clear-profile', account, rule: 'dull', reason: 'x' },
			{ action: 'close-room', room: 'nope', ...broke },
			{ action: 'delete-message', ...broke },
			{ action: 'shout', account, ...broke },
			null
		]) {
			expect(parseAct(bad)).toBeUndefined();
		}
	});

	it('suspends for a length it offers, never because the person asked', () => {
		const suspend = { action: 'suspend', account, ...broke };
		expect(parseAct({ ...suspend, days: 7 })?.days).toBe(7);
		expect(parseAct({ ...suspend, days: null })?.days).toBeNull();
		expect(parseAct(suspend)).toBeUndefined();
		expect(parseAct({ ...suspend, days: 5000 })).toBeUndefined();
		expect(parseAct({ ...suspend, days: 7, rule: 'asked' })).toBeUndefined();
		expect(parseAct({ action: 'delete-account', account, rule: 'asked' })?.rule).toBe('asked');
	});

	it('gives Pro for a length it offers and says what for, with no rule', () => {
		const give = { action: 'give-pro', account, days: 90, reason: ' Testing ' };
		expect(parseAct({ ...give, rule: 'spam' })).toEqual({ ...give, reason: 'Testing' });
		expect(parseAct({ ...give, days: null })?.days).toBeNull();
		for (const bad of [{ days: 7 }, { days: undefined }, { reason: ' ' }, { account: 'x' }]) {
			expect(parseAct({ ...give, ...bad })).toBeUndefined();
		}
		expect(parseAct({ action: 'take-pro', account })).toEqual({ action: 'take-pro', account });
	});

	it('takes the message too only when it comes from a report', () => {
		const suspend = { action: 'suspend', account, days: 1, deleteMessage: true, ...broke };
		expect(parseAct(suspend)?.deleteMessage).toBeUndefined();
		expect(parseAct({ ...suspend, report: 4 })?.deleteMessage).toBe(true);
	});
});
