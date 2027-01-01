import { describe, expect, it } from 'vitest';
import { isEasy, isStrained, sentLook, type SentLook } from './hd-strain.ts';

describe('sentLook', () => {
	it('reads the picture being sent, with only what the browser says', () => {
		const sent = { type: 'outbound-rtp', totalEncodeTime: 4, qualityLimitationReason: 'cpu' };
		expect(sentLook([{ type: 'codec' }, sent])).toEqual({ spent: 4, heldBack: 'cpu' });
		expect(sentLook([{ type: 'outbound-rtp' }])).toEqual({});
		const by = (powerEfficientEncoder: boolean) => ({
			type: 'outbound-rtp',
			powerEfficientEncoder
		});
		expect(sentLook([by(true)])).toEqual({ chip: true });
		expect(sentLook([by(false)])).toEqual({});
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

	it('lets a video chip hold a picture while it takes in the next, until they pile up', () => {
		const chip = (spent: number) => ({ spent, chip: true as const });
		expect(isStrained(chip(1), chip(3.8), 2)).toBe(false);
		expect(isStrained(chip(1), chip(5.2), 2)).toBe(true);
		expect(isEasy(chip(1), chip(2.8), 2)).toBe(true);
		expect(isEasy(chip(1), chip(3.2), 2)).toBe(false);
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
