import { describe, expect, it } from 'vitest';
import { accountOf, readCreditAccounts, readCreditAnswer } from './credited-accounts.ts';

describe('credited accounts', () => {
	it('name each person once, with a username', () => {
		const jo = { name: 'Jo Tanaka', user: 'jo' };
		expect(readCreditAccounts([jo])).toEqual([jo]);
		expect(accountOf([jo], ' jo  TANAKA')).toBe(jo);
		expect(readCreditAccounts([jo, { name: 'jo tanaka', user: 'other' }])).toBeUndefined();
		expect(readCreditAccounts([{ name: 'Jo', user: '' }])).toBeUndefined();
		expect(readCreditAccounts('jo')).toBeUndefined();
	});

	it('are answered yes, no, or no with the name taken off', () => {
		const credit = 'abcdefghij';
		expect(readCreditAnswer({ credit, accept: true })).toEqual({ credit, accept: true });
		expect(readCreditAnswer({ credit, accept: false, takeOff: true })).toEqual({
			credit,
			accept: false,
			takeOff: true
		});
		expect(readCreditAnswer({ credit, accept: true, takeOff: true })).toBeUndefined();
		expect(readCreditAnswer({ credit: 'no', accept: true })).toBeUndefined();
	});
});
