import { describe, expect, it } from 'vitest';
import { LEAST_BETWEEN_STRIKES, meteorSoon, startSky, stepSky, strikeSoon } from './sky.ts';

/** When each strike and shooting star began over `seconds`, at 30 frames a second. */
function watch(seconds: number, strikes: number, meteors: number, random = () => 0) {
	const sky = startSky(12);
	const began = { strikes: [] as number[], meteors: [] as number[] };
	let [strike, meteor] = [sky.strike, sky.meteorStart];
	let brightest = 0;
	for (let t = 12; t < 12 + seconds; t += 1 / 30) {
		stepSky(sky, t, strikes, meteors, random);
		if (sky.strike !== strike) began.strikes.push((strike = sky.strike));
		if (sky.meteorStart !== meteor && sky.meteorStart >= 0) began.meteors.push(sky.meteorStart);
		meteor = sky.meteorStart;
		brightest = Math.max(brightest, sky.lit, sky.bolt);
	}
	return { ...began, brightest };
}

describe('the sky of a layered background', () => {
	it('never strikes twice within four seconds, however many a minute are asked for', () => {
		const { strikes } = watch(120, 1000, 0);
		expect(strikes.length).toBeGreaterThan(20);
		for (const [i, at] of strikes.entries())
			if (i) expect(at - strikes[i - 1]).toBeGreaterThanOrEqual(LEAST_BETWEEN_STRIKES);
		// Nothing as the board opens.
		expect(strikes[0]).toBeGreaterThanOrEqual(12 + LEAST_BETWEEN_STRIKES);
	});

	it('strikes about as often as it is set to', () => {
		expect(watch(600, 3, 0, () => 0.5).strikes.length).toBeCloseTo(30, -1);
	});

	it('stays dark with none a minute', () => {
		expect(watch(60, 0, 0)).toEqual({ strikes: [], meteors: [], brightest: 0 });
	});

	it('goes on after the clock starts over', () => {
		const sky = startSky(3599);
		stepSky(sky, 3599.9, 12, 12, () => 0);
		for (let t = 0; t < 10; t += 1 / 30) stepSky(sky, t, 12, 12, () => 0);
		expect(sky.strike).toBeGreaterThan(0);
		expect(sky.t).toBeLessThan(10);
	});
});

describe('asking a preview for a strike or a shooting star', () => {
	it('shows it on the next step', () => {
		const sky = startSky(12);
		strikeSoon(sky);
		meteorSoon(sky);
		stepSky(sky, 12, 3, 4, () => 0);
		expect(sky.strike).toBe(12);
		expect(sky.meteorStart).toBe(12);
	});

	it('still keeps strikes four seconds apart', () => {
		const sky = startSky(12);
		strikeSoon(sky);
		stepSky(sky, 12, 3, 0, () => 0);
		strikeSoon(sky);
		stepSky(sky, 13, 3, 0, () => 0);
		expect(sky.strike).toBe(12);
		stepSky(sky, 12 + LEAST_BETWEEN_STRIKES, 3, 0, () => 0);
		expect(sky.strike).toBe(12 + LEAST_BETWEEN_STRIKES);
	});
});
