/**
 * When a layered background's lightning strikes and its stars shoot (M201). Each strike is one
 * soft flash, a quick rise and a slow fade, never a flicker, and strikes are at least four
 * seconds apart whatever a background asks for, far under the three flashes a second that WCAG
 * 2.3.1 allows (https://www.w3.org/TR/WCAG22/#three-flashes-or-below-threshold).
 */
export const LEAST_BETWEEN_STRIKES = 4;
const LEAST_BETWEEN_METEORS = 2;

export interface Sky {
	/** Seconds into the scene when it was last stepped. */
	t: number;
	/** How lit the clouds are and how bright the bolt is, 0 to 1. */
	lit: number;
	bolt: number;
	/** Where the bolt is across the board, 0 to 1, and what its shape is made from. */
	at: number;
	shape: number;
	/** Where a shooting star starts, its direction, and how far along it is, or -1. */
	meteor: [x: number, y: number, towards: number, along: number];
	strike: number;
	nextStrike: number;
	meteorStart: number;
	meteorTakes: number;
	nextMeteor: number;
}

/** A sky with nothing in it yet: the first strike and star wait, so opening a board never flashes. */
export const startSky = (t: number): Sky => ({
	t,
	lit: 0,
	bolt: 0,
	at: 0.5,
	shape: 0,
	meteor: [0, 0, 0, -1],
	strike: -10,
	nextStrike: t + LEAST_BETWEEN_STRIKES,
	meteorStart: -1,
	meteorTakes: 1,
	nextMeteor: t + LEAST_BETWEEN_METEORS
});

/** A wait of about a minute's share, from half to one and a half of it, and at least `least`. */
const wait = (aMinute: number, least: number, random: () => number) =>
	Math.max(least, ((0.5 + random()) * 60) / aMinute);

/** Moves `sky` on to `t`, with so many strikes and shooting stars a minute. */
export function stepSky(
	sky: Sky,
	t: number,
	strikes: number,
	meteors: number,
	random: () => number = Math.random
): void {
	// The scene's clock starts over each hour.
	if (t < sky.t) Object.assign(sky, startSky(t));
	sky.t = t;
	if (strikes > 0 && t >= sky.nextStrike) {
		sky.strike = t;
		sky.at = 0.15 + random() * 0.7;
		sky.shape = random() * 100;
		sky.nextStrike = t + wait(strikes, LEAST_BETWEEN_STRIKES, random);
	}
	const since = t - sky.strike;
	const lit = since >= 0 && since <= 2 && strikes > 0;
	const rise = Math.min(1, since / 0.08);
	sky.lit = lit ? rise * Math.exp(-Math.max(0, since - 0.08) * 2.6) * 0.8 : 0;
	sky.bolt = lit ? rise * Math.exp(-Math.max(0, since - 0.15) * 3.5) : 0;

	if (meteors > 0 && sky.meteorStart < 0 && t >= sky.nextMeteor) {
		sky.meteorStart = t;
		sky.meteorTakes = 0.6 + random() * 0.6;
		sky.meteor = [-0.6 + random() * 1.2, random() * 0.45, -0.5 - random() * 0.5, 0];
		sky.nextMeteor = t + wait(meteors, LEAST_BETWEEN_METEORS, random);
	}
	const along = sky.meteorStart < 0 ? -1 : (t - sky.meteorStart) / sky.meteorTakes;
	if (along > 1) sky.meteorStart = -1;
	sky.meteor[3] = along > 1 ? -1 : along;
}

/** What someone has asked a preview to show now: each count goes up by one for each ask. */
export interface SkyAsks {
	lightning: number;
	meteors: number;
}

/** Brings the next strike to now, or to the soonest it may come after the last one. */
export function strikeSoon(sky: Sky): void {
	sky.nextStrike = Math.max(sky.t, sky.strike + LEAST_BETWEEN_STRIKES);
}

/** Brings the next shooting star to now; one already flying finishes first. */
export function meteorSoon(sky: Sky): void {
	sky.nextMeteor = sky.t;
}
