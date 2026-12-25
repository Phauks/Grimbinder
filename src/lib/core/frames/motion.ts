/**
 * How a frame moves, as settings the app draws (Trevor, 2026-12-24: "Laurel and wreath
 * animations should be workshop items as well"; mockups-15). A motion is one of the app's own
 * moves with its speed, direction, strength and glow, each within its limits, so a shared one is
 * only ever data (shared files are data, never code) and can neither flash nor grow past the
 * room a seat keeps round it. A frame id carries a Workshop motion by its settings
 * (`motionCode`), so it moves at the table on devices that never added it.
 *
 * The app's ten (Trevor, 2026-10-28: motion in the laurel settings, then "add the additional
 * motion settings") are such settings too, under short names of their own.
 */

/** The moves the app can draw (`ui/seating/FrameDrawing.svelte`). */
export const MOTION_MOVES = [
	/** A band of light crossing the frame. */
	'sweep',
	/** A light going round the ring. */
	'orbit',
	/** The whole frame turning. */
	'turn',
	/** Two quick swells, then rest. */
	'pulse',
	/** Slowly brightening and dimming. */
	'breathe',
	/** Sparkles blinking round the frame. */
	'twinkle',
	/** The frame growing in again, up from its foot. */
	'regrow',
	/** An uneven glow, like a candle. */
	'flicker'
] as const;
export type MotionMove = (typeof MOTION_MOVES)[number];

export interface Motion {
	move: MotionMove;
	/** Seconds one time through takes. */
	seconds: number;
	/** Counter-clockwise, or right to left. */
	reverse?: true;
	/** How strong it is: the swell of a pulse, or how far breathe and flicker dim. */
	strength?: number;
	/** How many sparkles twinkle. */
	count?: number;
	/** A soft light round the frame, from none to full. */
	glow?: number;
}

type Range = readonly [min: number, max: number];
interface MoveLimits {
	seconds: Range;
	/** Whether it can go the other way. */
	reverses?: true;
	strength?: Range;
	count?: Range;
}

/**
 * What each move takes. The shortest times keep every move under three flashes a second (WCAG
 * 2.3.1), and a pulse swells no further than the room a seat keeps (`PULSE_ROOM`).
 */
export const PULSE_ROOM = 0.05;
export const MOTION_LIMITS: Readonly<Record<MotionMove, MoveLimits>> = {
	sweep: { seconds: [1.5, 20], reverses: true },
	orbit: { seconds: [1.5, 30], reverses: true },
	turn: { seconds: [6, 120], reverses: true },
	pulse: { seconds: [1, 10], strength: [0.01, PULSE_ROOM] },
	breathe: { seconds: [1.5, 20], strength: [0.1, 0.8] },
	twinkle: { seconds: [1, 10], count: [1, 16] },
	regrow: { seconds: [4, 60] },
	flicker: { seconds: [2, 20], strength: [0.1, 0.6] }
};

/** The app's own motions, in the order they are offered. */
const OWN = {
	shimmer: { name: 'Shimmer', motion: { move: 'sweep', seconds: 2.8 } },
	'shimmer-cw': { name: 'Clockwise shimmer', motion: { move: 'orbit', seconds: 3.2 } },
	'shimmer-ccw': {
		name: 'Counter-clockwise shimmer',
		motion: { move: 'orbit', seconds: 3.2, reverse: true }
	},
	'rotate-cw': { name: 'Rotate clockwise', motion: { move: 'turn', seconds: 24 } },
	'rotate-ccw': {
		name: 'Rotate counter-clockwise',
		motion: { move: 'turn', seconds: 24, reverse: true }
	},
	pulse: { name: 'Pulse', motion: { move: 'pulse', seconds: 1.8, strength: 0.05 } },
	breathe: { name: 'Breathe', motion: { move: 'breathe', seconds: 4, strength: 0.45 } },
	twinkle: { name: 'Twinkle', motion: { move: 'twinkle', seconds: 1.8, count: 6 } },
	regrow: { name: 'Regrow', motion: { move: 'regrow', seconds: 7 } },
	flicker: { name: 'Flicker', motion: { move: 'flicker', seconds: 2.6, strength: 0.34 } }
} as const satisfies Record<string, { name: string; motion: Motion }>;

/** A motion as a frame id carries it: `none`, one of the app's by name, or a `motionCode`. */
export type MotionId = string;
export const STILL: MotionId = 'none';

/** The app's motions, still first. */
export const FRAME_MOTIONS: readonly { id: MotionId; name: string }[] = [
	{ id: STILL, name: 'None' },
	...Object.entries(OWN).map(([id, { name }]) => ({ id, name }))
];

function within(raw: unknown, [min, max]: Range, whole = false): number | undefined {
	if (typeof raw !== 'number' || !(raw >= min && raw <= max)) return undefined;
	if (whole) return Number.isInteger(raw) ? raw : undefined;
	// Two decimals at most, so a motion's code stays short.
	return Math.round(raw * 100) / 100;
}

/** A motion's settings, each within its limits; undefined when any is missing or wrong. */
export function readMotion(raw: unknown): Motion | undefined {
	if (typeof raw !== 'object' || raw === null) return undefined;
	const from = raw as Partial<Record<keyof Motion, unknown>>;
	const move = MOTION_MOVES.find((m) => m === from.move);
	if (!move) return undefined;
	const limits = MOTION_LIMITS[move];
	const seconds = within(from.seconds, limits.seconds);
	const strength = limits.strength && within(from.strength, limits.strength);
	const count = limits.count && within(from.count, limits.count, true);
	const glow = from.glow === undefined ? 0 : within(from.glow, [0, 1]);
	if (
		seconds === undefined ||
		glow === undefined ||
		(limits.strength && strength === undefined) ||
		(limits.count && count === undefined) ||
		(from.reverse !== undefined && typeof from.reverse !== 'boolean')
	) {
		return undefined;
	}
	return {
		move,
		seconds,
		...(limits.reverses && from.reverse ? { reverse: true } : {}),
		...(strength === undefined ? {} : { strength }),
		...(count === undefined ? {} : { count }),
		...(glow ? { glow } : {})
	};
}

/** A motion as one short code: `m_turn_24_r___0.5`. It holds no `-` or `~`, as `wreathCode`. */
const motionCode = (m: Motion): MotionId =>
	['m', m.move, m.seconds, m.reverse ? 'r' : '', m.strength, m.count, m.glow].join('_');

const ownByCode = new Map(Object.entries(OWN).map(([id, own]) => [motionCode(own.motion), id]));

/** The id a frame carries for a motion: the app's own name for one it has, else its code. */
export function motionId(motion: Motion): MotionId {
	const code = motionCode(motion);
	return ownByCode.get(code) ?? code;
}

/** The motion an id names; undefined for `none`, and for one this app can't draw. */
export function motionOfId(id: MotionId): Motion | undefined {
	if (Object.hasOwn(OWN, id)) return OWN[id as keyof typeof OWN].motion;
	const [m, move, seconds, reverse, strength, count, glow, ...more] = id.split('_');
	if (m !== 'm' || more.length) return undefined;
	const number = (part: string | undefined) => (part ? Number(part) : undefined);
	const motion = readMotion({
		move,
		seconds: number(seconds),
		reverse: reverse === 'r',
		strength: number(strength),
		count: number(count),
		glow: number(glow)
	});
	// One motion has one id: any other spelling (extra zeros, the app's own by code) is refused.
	return motion && motionId(motion) === id ? motion : undefined;
}
