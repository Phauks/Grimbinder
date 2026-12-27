import { describe, expect, it } from 'vitest';
import { isEasy, isStrained, sentLook, type SentLook } from './hd-strain.ts';

describe('sentLook', () => {
	it('reads the picture being sent, with only what the browser says', () => {
		const sent = { type: 'outbound-rtp', totalEncodeTime: 4, qualityLimitationReason: 'cpu' };
		expect(sentLook([{ type: 'codec' }, sent])).toEqual({ spent: 4, heldBack: 'cpu' });
		expect(sentLook([{ type: 'outbound-rtp' }])).toEqual({});
		expect(sentLook([{ type: 'codec' }])).toBeUndefined();
	});
});

describe('isStrained', () => {
	const look = (spent?: number, heldBack?: SentLook['heldBack']) => ({ spent, heldBack });

	it('is when most of the time goes on making pictures', () => {
		expect(isStrained(look(1), look(1.6), 2)).toBe(false);
		expect(isStrained(look(1), look(2.4), 2)).toBe(true);
	});

	it('is when the browser says the processor holds it back', () => {
		expect(isStrained(look(1), look(1.1, 'cpu'), 2)).toBe(true);
	});

	it("isn't when the browser says nothing of it", () => {
		expect(isStrained(look(), look(), 2)).toBe(false);
	});
});

describe('isEasy', () => {
	it('is when there is room for twice the work', () => {
		expect(isEasy({ spent: 1 }, { spent: 1.34 }, 2)).toBe(true);
		expect(isEasy({ spent: 1 }, { spent: 1.6 }, 2)).toBe(false);
	});

	it("isn't on a slow connection, or when the browser doesn't say how busy it was", () => {
		expect(isEasy({ spent: 1 }, { spent: 1.1, heldBack: 'bandwidth' }, 2)).toBe(false);
		expect(isEasy({}, {}, 2)).toBe(false);
	});
});
