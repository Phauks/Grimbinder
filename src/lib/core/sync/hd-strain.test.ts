import { describe, expect, it } from 'vitest';
import { isStrained, sentLook } from './hd-strain.ts';

describe('sentLook', () => {
	it('reads the picture being sent, with only what the browser says', () => {
		const sent = { type: 'outbound-rtp', totalEncodeTime: 4, qualityLimitationReason: 'cpu' };
		expect(sentLook([{ type: 'codec' }, sent])).toEqual({ spent: 4, heldBack: true });
		expect(sentLook([{ type: 'outbound-rtp' }])).toEqual({ heldBack: false });
		expect(sentLook([{ type: 'codec' }])).toBeUndefined();
	});
});

describe('isStrained', () => {
	const look = (spent?: number, heldBack = false) => ({ spent, heldBack });

	it('is when most of the time goes on making pictures', () => {
		expect(isStrained(look(1), look(1.6), 2)).toBe(false);
		expect(isStrained(look(1), look(2.4), 2)).toBe(true);
	});

	it('is when the browser says the processor holds it back', () => {
		expect(isStrained(look(1), look(1.1, true), 2)).toBe(true);
	});

	it("isn't when the browser says nothing of it", () => {
		expect(isStrained(look(), look(), 2)).toBe(false);
	});
});
