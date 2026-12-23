import { afterEach, describe, expect, it } from 'vitest';
import { screenHeight, trackScreenHeight } from './screen-height.ts';

describe('trackScreenHeight', () => {
	let stop: (() => void) | undefined;
	afterEach(() => stop?.());

	/** How tall a box of `--screen-height` is drawn. */
	function drawn(): number {
		const box = document.createElement('div');
		box.style.height = 'var(--screen-height, 1px)';
		document.body.append(box);
		const { height } = box.getBoundingClientRect();
		box.remove();
		return height;
	}

	it("is the window's height", () => {
		stop = trackScreenHeight();
		expect(drawn()).toBeCloseTo(window.innerHeight, 0);
		expect(screenHeight()).toBeCloseTo(window.innerHeight, 0);
	});

	it('is never taller than a box pinned to the window, whatever 100dvh says', async () => {
		stop = trackScreenHeight();
		const pinned = document.body.lastElementChild as HTMLElement;
		// The window is shorter than 100dvh says.
		pinned.style.insetBlockEnd = '65px';
		await expect.poll(drawn).toBeCloseTo(window.innerHeight - 65, 0);
		expect(screenHeight()).toBeCloseTo(window.innerHeight - 65, 0);
	});

	it('leaves nothing behind', () => {
		const before = document.body.childElementCount;
		trackScreenHeight()();
		expect(document.body.childElementCount).toBe(before);
		expect(document.documentElement.style.getPropertyValue('--screen-height')).toBe('');
	});
});
