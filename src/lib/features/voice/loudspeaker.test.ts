import { describe, expect, it } from 'vitest';
import { playing } from './loudspeaker.ts';

describe('how a voice is played at a volume', () => {
	it('uses the element alone up to 100%', () => {
		expect(playing(1, true, true)).toEqual({ muted: false, element: 1 });
		expect(playing(0.4, true, true)).toEqual({ muted: false, element: 0.4 });
	});

	it('uses Web Audio above 100%, never both at once', () => {
		expect(playing(2, true, true)).toEqual({ muted: true, element: 1, gain: 2 });
	});

	it('uses Web Audio for any other volume where the element ignores its own (iPhones)', () => {
		expect(playing(0.4, false, true)).toEqual({ muted: true, element: 1, gain: 0.4 });
		expect(playing(1, false, true)).toEqual({ muted: false, element: 1 });
	});

	it('is silent only when muted, not while Web Audio waits for a tap', () => {
		expect(playing(0, true, true).muted).toBe(true);
		expect(playing(0, false, false).muted).toBe(true);
		expect(playing(2, true, false)).toEqual({ muted: false, element: 1 });
		expect(playing(0.4, false, false)).toEqual({ muted: false, element: 0.4 });
	});
});
