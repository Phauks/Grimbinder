/**
 * Which part of a camera's picture keeps its person's face in the middle (M234), and how it gets
 * there: slowly, not at all for small movements, and never so close that the picture is soft.
 * Places and sizes are parts of the whole picture, from 0 to 1.
 */

/** Where a face is, from brow to chin. */
export interface FaceBox {
	x: number;
	y: number;
	width: number;
	height: number;
}

/** The part shown, in the picture's own shape: `size` of its width and of its height. */
export interface Frame {
	x: number;
	y: number;
	size: number;
}

export const WHOLE: Frame = { x: 0, y: 0, size: 1 };

/** How much of the frame a face fills, by its longer side. */
const FACE_SHARE = 0.38;
/** Smaller for someone who signs, so their hands stay in the picture. */
const SIGNER_SHARE = 0.18;
/** The frame is never narrower than this many faces, whatever else it asks. */
const LEAST_FACES = 1.6;
/** How far down the frame the middle of the face is: a little room for hair, more for shoulders. */
const FACE_AT = 0.46;
/**
 * The fewest of the camera's own lines in a frame: twice what a face on a seat has
 * (call-pictures.ts), and three quarters of one shown big.
 */
const LEAST_LINES = 360;

const between = (least: number, value: number, most: number): number =>
	Math.min(most, Math.max(least, value));

/** The frame for `face` in a picture whose shorter side is `lines` pixels. */
export function frameFor(face: FaceBox, lines: number, signs = false): Frame {
	const across = face.x + face.width / 2;
	const down = face.y + face.height / 2;
	const longer = Math.max(face.width, face.height);
	const fits = longer / (signs ? SIGNER_SHARE : FACE_SHARE);
	// The largest frame that has the face in its middle without going past the picture's edge.
	const centred = Math.min(
		2 * across,
		2 * (1 - across),
		down / FACE_AT,
		(1 - down) / (1 - FACE_AT)
	);
	const least = Math.max(LEAST_LINES / lines, longer * LEAST_FACES);
	const size = between(Math.min(1, least), signs ? fits : Math.min(fits, centred), 1);
	return {
		x: between(0, across - size / 2, 1 - size),
		y: between(0, down - size * FACE_AT, 1 - size),
		size
	};
}

/** A face this much bigger than the one followed is the person's, and that one wasn't. */
const BIGGER = 1.5;

/** The face to follow of those found: the one followed so far, unless another is far bigger. */
export function faceToFollow(
	found: readonly FaceBox[],
	followed: FaceBox | undefined
): FaceBox | undefined {
	const biggest = found.toSorted((a, b) => b.height - a.height)[0];
	if (!followed || !biggest) return biggest;
	const near = found
		.map((face) => ({ face, far: distance(face, followed) }))
		.toSorted((a, b) => a.far - b.far)[0];
	const same = near.far < Math.max(followed.width, followed.height);
	return same && biggest.height < near.face.height * BIGGER ? near.face : biggest;
}

const distance = (a: FaceBox, b: FaceBox): number =>
	Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2);

/**
 * Where to look when the whole picture shows no face: someone far from the camera is only found
 * in a part of it, as the model sees whatever it is given very small.
 */
const PARTS: readonly Frame[] = [
	{ x: 0.25, y: 0.25, size: 0.5 },
	{ x: 0, y: 0, size: 0.5 },
	{ x: 0.5, y: 0, size: 0.5 },
	{ x: 0, y: 0.5, size: 0.5 },
	{ x: 0.5, y: 0.5, size: 0.5 }
];
/** Round a face already found, a part this many times its size. */
const ROUND_FACE = 4;
/** One look in this many is at the whole picture all the same, for a bigger face. */
const WHOLE_EVERY = 10;

/** The part of the picture to look for the face in, on the `look`th look since it was last there. */
export function lookIn(followed: FaceBox | undefined, look: number): Frame {
	if (!followed) return [WHOLE, ...PARTS][look % (PARTS.length + 1)];
	const size = between(0.3, Math.max(followed.width, followed.height) * ROUND_FACE, 1);
	if (look % WHOLE_EVERY === WHOLE_EVERY - 1) return WHOLE;
	return {
		x: between(0, followed.x + followed.width / 2 - size / 2, 1 - size),
		y: between(0, followed.y + followed.height / 2 - size / 2, 1 - size),
		size
	};
}

/** How far the wanted frame drifts, as a part of the frame, before the picture follows. */
const SLACK = 0.08;
/** How fast it follows: there in about two seconds, slow at both ends. */
const PACE = 2.5;
/** Nobody found for this long, in ms: the whole picture again. */
export const LOST_MS = 4000;

const SIDES = ['x', 'y', 'size'] as const;

/** Moves the frame smoothly after the face. Times are in ms. */
export class FaceFollower {
	#aim: Frame = WHOLE;
	#now: Frame = { ...WHOLE };
	#speed: Frame = { x: 0, y: 0, size: 0 };
	#at: number | undefined;
	#seenAt = 0;

	/** The face is in `wanted`'s middle at `now`. */
	see(wanted: Frame, now: number): void {
		this.#seenAt = now;
		const { x, y, size } = this.#aim;
		const drift = Math.max(
			Math.abs(wanted.x + wanted.size / 2 - x - size / 2),
			Math.abs(wanted.y + wanted.size / 2 - y - size / 2),
			Math.abs(wanted.size - size)
		);
		if (drift > SLACK * size) this.#aim = wanted;
	}

	/** The frame to show at `now`. */
	frame(now: number): Frame {
		if (now - this.#seenAt > LOST_MS) this.#aim = WHOLE;
		const seconds = (now - (this.#at ?? now)) / 1000;
		this.#at = now;
		// A spring that never swings past where it is going (critically damped), worked out exactly.
		const left = Math.exp(-PACE * seconds);
		for (const side of SIDES) {
			const away = this.#now[side] - this.#aim[side];
			const push = this.#speed[side] + PACE * away;
			this.#now[side] = this.#aim[side] + (away + push * seconds) * left;
			this.#speed[side] = (this.#speed[side] - PACE * push * seconds) * left;
		}
		const size = between(0, this.#now.size, 1);
		return {
			x: between(0, this.#now.x, 1 - size),
			y: between(0, this.#now.y, 1 - size),
			size
		};
	}
}
