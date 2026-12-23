import { describe, expect, it } from 'vitest';
import { dragged, furthest, keyed, pressed, thumb, type SideScroll } from './side-scroll.ts';

const row = (at: number, room = 400, all = 1000): SideScroll => ({ at, room, all });

describe('the sums behind a sideways scroll bar', () => {
	it('has nothing to scroll when all of the row shows, or all but a fraction of a pixel', () => {
		expect(furthest(row(0, 400, 400))).toBe(0);
		expect(furthest(row(0, 400, 400.6))).toBe(0);
		expect(thumb(row(0, 400, 400))).toEqual({ start: 0, width: 1 });
	});

	it('runs the thumb from one end of the bar to the other', () => {
		expect(thumb(row(0))).toEqual({ start: 0, width: 0.4 });
		expect(thumb(row(600)).start).toBeCloseTo(0.6);
		expect(thumb(row(300)).start).toBeCloseTo(0.3);
	});

	it('keeps the thumb long enough to grab, still reaching both ends', () => {
		const long = thumb(row(9600, 400, 10000));
		expect(long.width).toBe(0.12);
		expect(long.start + long.width).toBeCloseTo(1);
	});

	it('follows a drag, and stops at the ends', () => {
		expect(dragged(row(0), 0.3)).toBeCloseTo(300);
		expect(dragged(row(0), 5)).toBe(600);
		expect(dragged(row(300), -5)).toBe(0);
	});

	it('goes a screenful towards a click beside the thumb, and nowhere for one on it', () => {
		expect(pressed(row(0), 0.9)).toBe(320);
		expect(pressed(row(600), 0.1)).toBe(280);
		expect(pressed(row(0), 0.2)).toBe(0);
	});

	it('answers the arrow, page, Home and End keys only', () => {
		expect(keyed(row(100), 'ArrowRight')).toBe(180);
		expect(keyed(row(100), 'ArrowLeft')).toBe(20);
		expect(keyed(row(100), 'PageDown')).toBe(420);
		expect(keyed(row(100), 'Home')).toBe(0);
		expect(keyed(row(100), 'End')).toBe(600);
		expect(keyed(row(100), 'Tab')).toBeUndefined();
	});
});
