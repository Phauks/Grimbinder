import { expect, it } from 'vitest';
import { parseMovingMotion } from './motion.ts';

it('reads the frame rate, falling back to 30 a second', () => {
	expect(parseMovingMotion(undefined)).toEqual({ fps: '30' });
	expect(parseMovingMotion({ fps: 'screen' })).toEqual({ fps: 'screen' });
	expect(parseMovingMotion({ fps: 12 })).toEqual({ fps: '30' });
});
