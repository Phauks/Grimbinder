import { describe, expect, it } from 'vitest';
import { addressAllowed, parseAddressList, readAddress, readAddresses } from './key-addresses.ts';

describe('API key addresses', () => {
	it('reads IPv4 and IPv6 ranges, and bare addresses as ranges of one', () => {
		expect(readAddress('203.0.113.7/24')).toBe('203.0.113.0/24');
		expect(readAddress('198.51.100.7')).toBe('198.51.100.7/32');
		expect(readAddress('2001:db8::1/32')).toBe('2001:db8:0:0:0:0:0:0/32');
		expect(readAddress('::ffff:192.0.2.1')).toBe('0:0:0:0:0:ffff:c000:201/128');
		for (const bad of ['256.1.1.1', '1.2.3', '1.2.3.4/33', '2001:db8::1::2', 'example.com', '']) {
			expect(readAddress(bad), bad).toBeUndefined();
		}
	});

	it('reads a typed list, and refuses it whole when one entry is wrong', () => {
		expect(parseAddressList('203.0.113.0/24, 198.51.100.7\n2001:db8::/32')).toEqual([
			'203.0.113.0/24',
			'198.51.100.7/32',
			'2001:db8:0:0:0:0:0:0/32'
		]);
		expect(parseAddressList('203.0.113.0/24, nope')).toBeUndefined();
		expect(parseAddressList(' ')).toBeUndefined();
		expect(readAddresses(null)).toBeNull();
		expect(readAddresses(['10.0.0.0/8'])).toEqual(['10.0.0.0/8']);
		expect(readAddresses('10.0.0.0/8')).toBeUndefined();
		expect(readAddresses(Array(21).fill('10.0.0.1'))).toBeUndefined();
	});

	it('lets in an address inside a range, and nothing else', () => {
		const ranges = ['203.0.113.0/24', '2001:db8:0:0:0:0:0:0/32'];
		expect(addressAllowed('203.0.113.200', ranges)).toBe(true);
		expect(addressAllowed('203.0.114.1', ranges)).toBe(false);
		expect(addressAllowed('2001:db8:5::9', ranges)).toBe(true);
		expect(addressAllowed('2001:db9::1', ranges)).toBe(false);
		expect(addressAllowed(null, ranges)).toBe(false);
		expect(addressAllowed('10.0.0.1', ['0.0.0.0/0'])).toBe(true);
	});
});
