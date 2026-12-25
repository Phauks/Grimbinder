import { describe, expect, it } from 'vitest';
import {
	frameById,
	FRAME_MOTIONS,
	MOTION_LIMITS,
	motionFile,
	motionId,
	motionOfId,
	parseFrameId,
	readMotion,
	readMotionFile,
	restyleFrame,
	STILL
} from './index.ts';

const slow = { move: 'turn', seconds: 60, reverse: true, glow: 0.4 } as const;

describe('laurel motions', () => {
	it("are the app's own by name, and a Workshop one by its settings", () => {
		for (const { id } of FRAME_MOTIONS.filter((m) => m.id !== STILL)) {
			const motion = motionOfId(id)!;
			expect(readMotion(motion)).toEqual(motion);
			// The same settings from a file are the app's own motion, not a second one.
			expect(motionId(motion)).toBe(id);
		}
		const id = motionId(slow);
		expect(id).toBe('m_turn_60_r___0.4');
		expect(motionOfId(id)).toEqual(slow);
	});

	it('travel in a frame id, so others see it without the file', () => {
		const vines = frameById('vines-gold')!;
		const moving = restyleFrame(vines, { motion: motionId(slow) });
		expect(moving.id).toBe('vines-gold~m_turn_60_r___0.4');
		expect(frameById(moving.id)).toMatchObject({ colour: 'gold', moves: slow });
		expect(parseFrameId(moving.id)).toBe(moving.id);
	});

	it('stay within limits that never flash or outgrow the seat', () => {
		// WCAG 2.3.1: no more than three flashes a second. Flicker dips four times each round.
		expect(4 / MOTION_LIMITS.flicker.seconds[0]).toBeLessThanOrEqual(3);
		expect(readMotion({ move: 'flicker', seconds: 0.2, strength: 0.6 })).toBeUndefined();
		expect(readMotion({ move: 'pulse', seconds: 2, strength: 0.5 })).toBeUndefined();
		expect(readMotion({ move: 'pulse', seconds: 2 })).toBeUndefined();
		expect(readMotion({ move: 'twinkle', seconds: 2, count: 2.5 })).toBeUndefined();
		expect(readMotion({ move: 'explode', seconds: 2 })).toBeUndefined();
		// What a move doesn't take is left out.
		expect(readMotion({ move: 'turn', seconds: 9, count: 4, script: 'x' })).toEqual({
			move: 'turn',
			seconds: 9
		});
	});

	it.each(['m_turn_60.0____', 'm_turn_24____', 'm_turn_60', 'm_pulse_0.1___', 'm', 'sway'])(
		'a frame moving by %s stays still',
		(id) => {
			expect(motionOfId(id)).toBeUndefined();
			expect(parseFrameId(`vines-gold~${id}`)).toBe('vines-gold');
		}
	);
});

describe('laurel motion file', () => {
	const file = {
		kind: 'laurel-motion',
		format: 1,
		id: 'slow-turn',
		name: 'Slow turn',
		motion: slow
	};

	it('reads its own fields only, and writes back the same', () => {
		const read = readMotionFile({ ...file, extra: 1 });
		expect(read).toEqual({
			ok: true,
			motion: { id: 'slow-turn', name: 'Slow turn', motion: slow }
		});
		expect(read.ok && motionFile(read.motion)).toEqual(file);
	});

	it.each([
		[{ kind: 'laurel' }, 'not-motion'],
		[{ format: 2 }, 'other-format'],
		[{ id: 'Slow Turn' }, 'no-id'],
		[{ name: ' ' }, 'no-name'],
		[{ about: 'x'.repeat(2001) }, 'too-long'],
		[{ motion: { move: 'turn', seconds: 1 } }, 'bad-motion']
	])('refuses %j', (change, problem) => {
		expect(readMotionFile({ ...file, ...change })).toMatchObject({ ok: false, problem });
	});
});
