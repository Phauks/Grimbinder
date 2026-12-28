/**
 * How the logo's two moons move, and when (Trevor, 2026-12-23: "I like the animations, design so
 * we can add more and edit in the future"). Everything there is to change is in this file:
 *
 * - To change a move, edit its `frames`, `ms` or `stagger`.
 * - To add one, add an entry to `MOON_MOVES`.
 * - To choose what plays when, name a move in `MOON_MOMENTS`, or `null` for nothing.
 *
 * The moons change as the real one does (Trevor, 2026-12-23: "more reflective of how the moon
 * actually transitions"): new, waxing crescent, first quarter, gibbous, full, then back through
 * the last quarter, the light always crossing from right to left as it does seen from the north
 * (https://science.nasa.gov/moon/moon-phases/). A frame names the phase it reaches, and a moon
 * always goes forward through the month to get there, never back.
 *
 * Then run `npm run moons:sync`, which copies the opening's moves into the loading screen
 * (`src/app.html`), shown before any of the app's code is there. `moves.test.ts` checks that
 * every move ends as the moons then stand. Nothing plays while animations are off.
 */

/** The phases a frame can name, as the part of a month gone since new moon. */
export const MOON_PHASES = {
	new: 0,
	'first-quarter': 0.25,
	full: 0.5,
	'last-quarter': 0.75
} as const;

/** How one moon looks. Anything left out is as the logo stands: in place, a crescent, straight. */
export interface MoonPose {
	/** How far it has sunk behind the word: 0 in its place, 1 out of sight. */
	sunk?: number;
	/** Its phase. Left out, the crescent the logo has it as: the left waning, the right waxing. */
	phase?: keyof typeof MOON_PHASES;
	/** How far it has swung on its outer edge, in degrees, as a saloon door. */
	turn?: number;
}

/** How a moon gets to a frame: `smooth` slows at both ends, `settle` runs a little past it. */
export type MoonEase = 'steady' | 'smooth' | 'settle';

export interface MoonFrame extends MoonPose {
	/** When, from 0 at the move's start to 1 at its end. */
	at: number;
	/** Whole months it goes through on its way here, as well as the part it needs. */
	months?: number;
	/** `smooth` when left out. */
	ease?: MoonEase;
}

export interface MoonMove {
	/** How long one moon takes, in milliseconds. */
	ms: number;
	/** How long the right moon waits after the left, in milliseconds. */
	stagger: number;
	/** In order, the first at 0 and the last at 1. */
	frames: readonly [MoonFrame, ...MoonFrame[]];
}

export const MOON_MOVES = {
	/** Two full moons rise from behind the word, then wane: the left to its last crescent, the
	 * right on through new moon to its first. */
	moonrise: {
		ms: 2600,
		stagger: 180,
		frames: [
			{ at: 0, sunk: 1, phase: 'full' },
			{ at: 0.4, phase: 'full', ease: 'settle' },
			{ at: 1 }
		]
	},
	/** The moons swing like a pair of saloon doors, less each time, and settle. */
	'saloon-doors': {
		ms: 2400,
		stagger: 0,
		frames: [
			{ at: 0 },
			{ at: 0.1, turn: 66 },
			{ at: 0.3, turn: -38 },
			{ at: 0.5, turn: 21 },
			{ at: 0.68, turn: -11 },
			{ at: 0.84, turn: 5 },
			{ at: 1 }
		]
	},
	/** Both moons go on to full: the right waxes, the left goes through new moon first. */
	'turn-full': { ms: 2200, stagger: 0, frames: [{ at: 0 }, { at: 1, phase: 'full' }] },
	/** Both go on from full to the crescents. */
	'turn-crescent': { ms: 2200, stagger: 0, frames: [{ at: 0, phase: 'full' }, { at: 1 }] },
	/** A whole month at an even speed, so each moon looks like a ball spinning in the light. */
	spin: { ms: 2400, stagger: 0, frames: [{ at: 0 }, { at: 1, months: 1, ease: 'steady' }] }
} satisfies Record<string, MoonMove>;

export type MoonMoveId = keyof typeof MOON_MOVES;

export const MOON_MOMENTS = {
	/** The app opens: on its loading screen, or on the first logo when it opened too fast for one. */
	appOpens: 'moonrise',
	/** Over and over on the loading screen after that, until the app is there. */
	appStillLoading: 'spin',
	/** The menu opens. */
	menuOpens: 'saloon-doors',
	/** An error screen opens, the couldn't-start one too (`npm run moons:sync`). */
	errorOpens: 'saloon-doors',
	/** Night falls in a game; the moons stand full until day. */
	nightFalls: 'turn-full',
	/** Day breaks in a game. */
	dayBreaks: 'turn-crescent'
} satisfies Record<string, MoonMoveId | null>;

export type MoonMoment = keyof typeof MOON_MOMENTS;

/** The move a moment plays, if any. */
export const moveAt = (moment: MoonMoment): MoonMove | undefined => {
	const id: MoonMoveId | null = MOON_MOMENTS[moment];
	return id ? MOON_MOVES[id] : undefined;
};
