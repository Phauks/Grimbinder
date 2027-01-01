import { describe, expect, it } from 'vitest';
import {
	faceToFollow,
	FaceFollower,
	frameFor,
	lookIn,
	LOST_MS,
	WHOLE,
	type FaceBox,
	type Frame
} from './face-framing.ts';

/** A face `size` of the picture's height, its middle at (`x`, `y`), in a 4 by 3 picture. */
const face = (x: number, y: number, size: number): FaceBox => ({
	x: x - (size * 0.75) / 2,
	y: y - size / 2,
	width: size * 0.75,
	height: size
});

/** Where in `frame` the middle of a face at (`x`, `y`) is. */
const seenAt = (frame: Frame, x: number, y: number) => [
	(x - frame.x) / frame.size,
	(y - frame.y) / frame.size
];

describe('the frame round a face', () => {
	it('puts a face from the side in the middle, closer', () => {
		const frame = frameFor(face(0.7, 0.55, 0.15), 720);
		const [across, down] = seenAt(frame, 0.7, 0.55);
		expect(across).toBeCloseTo(0.5);
		expect(down).toBeCloseTo(0.46);
		expect(frame.size).toBeLessThan(0.6);
	});

	it('never zooms in so far that the picture is soft', () => {
		expect(frameFor(face(0.5, 0.5, 0.05), 720).size).toBeCloseTo(0.5);
		expect(frameFor(face(0.5, 0.5, 0.05), 480).size).toBeCloseTo(0.75);
		expect(frameFor(face(0.2, 0.5, 0.05), 240)).toEqual(WHOLE);
	});

	it('stays inside the picture, however near its edge the face is', () => {
		for (const x of [0.02, 0.5, 0.98])
			for (const y of [0.02, 0.5, 0.98])
				for (const size of [0.05, 0.3, 0.9]) {
					const frame = frameFor(face(x, y, size), 720);
					expect(frame.size).toBeLessThanOrEqual(1);
					for (const side of [frame.x, frame.y]) {
						expect(side).toBeGreaterThanOrEqual(0);
						expect(side + frame.size).toBeLessThanOrEqual(1 + 1e-9);
					}
				}
	});

	it('shows all of a face close to the camera', () => {
		expect(frameFor(face(0.3, 0.5, 0.6), 720).size).toBeGreaterThan(0.9);
	});

	it('leaves room for the hands of someone who signs', () => {
		const at = face(0.6, 0.5, 0.2);
		expect(frameFor(at, 720, true).size).toBe(1);
		expect(frameFor(at, 720).size).toBeLessThan(0.6);
	});
});

describe('which face is followed', () => {
	const mine = face(0.3, 0.5, 0.2);

	it('is the biggest at first', () => {
		expect(faceToFollow([face(0.8, 0.4, 0.1), mine], undefined)).toEqual(mine);
		expect(faceToFollow([], mine)).toBeUndefined();
	});

	it('stays the same one when someone about as near joins in', () => {
		const moved = face(0.33, 0.5, 0.2);
		expect(faceToFollow([face(0.8, 0.5, 0.25), moved], mine)).toEqual(moved);
	});

	it('changes to one far bigger, as a poster was followed until then', () => {
		const near = face(0.7, 0.5, 0.4);
		expect(faceToFollow([mine, near], mine)).toEqual(near);
	});
});

describe('where a face is looked for', () => {
	it('is the whole picture, then parts of it that cover all of it', () => {
		expect(lookIn(undefined, 0)).toEqual(WHOLE);
		const parts = [1, 2, 3, 4, 5].map((look) => lookIn(undefined, look));
		for (const x of [0.1, 0.5, 0.9])
			for (const y of [0.1, 0.5, 0.9])
				expect(
					parts.some((p) => x >= p.x && x <= p.x + p.size && y >= p.y && y <= p.y + p.size)
				).toBe(true);
	});

	it('is round a face already found, and now and then the whole picture', () => {
		const part = lookIn(face(0.9, 0.5, 0.1), 0);
		expect(part.size).toBeCloseTo(0.4);
		expect(part.x + part.size).toBeCloseTo(1);
		expect(lookIn(face(0.9, 0.5, 0.1), 9)).toEqual(WHOLE);
	});
});

describe('following a face', () => {
	const wanted: Frame = { x: 0.4, y: 0.2, size: 0.5 };
	/** Every frame for `seconds` from `from`, 25 a second. */
	const play = (follower: FaceFollower, from: number, seconds: number, seen?: Frame): Frame[] =>
		Array.from({ length: seconds * 25 }, (_, i) => {
			const now = from + i * 40;
			if (seen) follower.see(seen, now);
			return follower.frame(now);
		});

	it('starts with the whole picture and gets there smoothly', () => {
		const frames = play(new FaceFollower(), 0, 4, wanted);
		expect(frames[0]).toEqual(WHOLE);
		const steps = frames.slice(1).map((frame, i) => frames[i].size - frame.size);
		expect(Math.min(...steps)).toBeGreaterThanOrEqual(0);
		expect(Math.max(...steps)).toBeLessThan(0.025);
		expect(steps[0]).toBeLessThan(Math.max(...steps) / 2);
		expect(frames.at(-1)!.x).toBeCloseTo(0.4, 2);
		expect(frames.at(-1)!.size).toBeCloseTo(0.5, 2);
	});

	it('stays still for a small movement', () => {
		const follower = new FaceFollower();
		play(follower, 0, 8, wanted);
		const before = follower.frame(8000);
		const after = play(follower, 8000, 2, { ...wanted, x: 0.42 }).at(-1)!;
		expect(after.x).toBeCloseTo(before.x, 3);
		expect(play(follower, 10_000, 4, { ...wanted, x: 0.3 }).at(-1)!.x).toBeCloseTo(0.3, 2);
	});

	it('shows the whole picture again once nobody is there', () => {
		const follower = new FaceFollower();
		play(follower, 0, 5, wanted);
		expect(play(follower, 5000, 2).at(-1)!.size).toBeCloseTo(0.5, 2);
		expect(play(follower, 5000 + LOST_MS, 5).at(-1)!.size).toBeCloseTo(1, 2);
	});
});
