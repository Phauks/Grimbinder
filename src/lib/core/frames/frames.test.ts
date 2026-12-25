import { describe, expect, it } from 'vitest';
import { LAUREL_COLOURS, LAUREL_FACE_RADIUS, type LaurelColour } from './laurel.ts';
import { readLaurelFile, wreathCode, type LaurelFile } from './laurel-file.ts';
import fixtures from './laurels.fixture.json';
import {
	DEFAULT_FRAME,
	FACE_RADIUS,
	FRAME_REACH,
	FRAME_FORMS,
	frameById,
	frameChoices,
	frameId,
	frameOf,
	LAUREL_NAME,
	parseFrameId,
	restyleFrame,
	seatFrame,
	type Frame
} from './frames.ts';
import { FRAME_MOTIONS } from './motion.ts';

/** A Wildheart laurel, as read from its Workshop file. */
function laurel(id: string): LaurelFile {
	const read = readLaurelFile(fixtures.find((f) => f.id === id));
	if (!read.ok) throw new Error(id);
	return read.laurel;
}
const olive = laurel('olive');
const myrtle = laurel('myrtle');
/** A laurel's frame id in a colour, and a motion when it moves. */
const laurelId = (l: LaurelFile, colour: LaurelColour, motion = '') =>
	`${wreathCode(l.wreath)}-${colour}${motion ? `~${motion}` : ''}`;

const colours = Object.keys(LAUREL_COLOURS) as LaurelColour[];

describe('frames', () => {
	it('keeps the forms the app draws, with unique ids; laurels come from the Library', () => {
		const ids = FRAME_FORMS.map((form) => form.id);
		expect(ids.slice(0, 7)).toEqual([
			'ring',
			'double-gold',
			'studded',
			'clock',
			'scalloped',
			'vines',
			'candle'
		]);
		expect(ids).toHaveLength(7);
		expect(new Set(ids).size).toBe(ids.length);
		expect(DEFAULT_FRAME).toBe('none');
	});

	it("offers None, every form, then the player's laurels under their own names", () => {
		const all = frameChoices();
		expect(all).toHaveLength(FRAME_FORMS.length + 1);
		expect(all[0]).toMatchObject({ id: 'none', drawing: [] });
		// Each form in its own colour until one is picked, then all in that one.
		expect(all.map((frame) => frame.id)).toContain('vines-green');
		expect(frameChoices('gold', 'rotate-cw')[1].id).toBe('ring-gold~rotate-cw');
		const withLaurels = frameChoices('demon', 'none', [olive]);
		expect(withLaurels.at(-1)).toMatchObject({ id: laurelId(olive, 'demon'), name: 'Olive' });
	});

	it('draws every form, in every colour, outside the face and inside the token', () => {
		for (const form of FRAME_FORMS) {
			for (const colour of colours) {
				const frame = frameOf(form, colour);
				expect(frame.drawing.length).toBeGreaterThan(0);
				for (const part of frame.drawing) {
					if (part.shape === 'path') {
						const numbers = part.d.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
						expect(numbers.every((n) => n >= 0 && n <= 100)).toBe(true);
						continue;
					}
					const reach = part.shape === 'circle' ? part.r : Math.max(part.rx, part.ry);
					const centre = Math.hypot(part.cx - 50, part.cy - 50);
					// A shape centred on the middle is a ring round the face.
					const outer = centre < 0.01 ? reach + (part.width ?? 0) / 2 : centre + reach;
					expect(outer, `${frame.id} stays inside the token`).toBeLessThanOrEqual(50.5);
					const inner = centre < 0.01 ? reach - (part.width ?? 0) / 2 : centre - reach;
					expect(inner, `${frame.id} clears the face`).toBeGreaterThanOrEqual(FACE_RADIUS - 0.5);
				}
			}
		}
	});

	it('takes any colour on any form, the simple ring too (Trevor, 2026-10-28)', () => {
		const ring = frameById('ring-minion');
		expect(ring).toMatchObject({ form: 'ring', colour: 'minion' });
		expect(ring?.drawing[0].stroke).toBe(LAUREL_COLOURS.minion[0]);
		expect(frameById('ring')?.drawing[0].stroke).toBe('var(--token-rim)');
		// Studded ring joined Double ring as its own frame (Trevor, 2026-11-09).
		expect(frameById('studded-demon')).toMatchObject({ form: 'studded', colour: 'demon' });
		expect(frameById('double-gold-silver')).toMatchObject({
			form: 'double-gold',
			colour: 'silver'
		});
	});

	it('reads back only ids that name a frame, older ids as their form in its own colour', () => {
		expect(parseFrameId('none')).toBe('none');
		expect(parseFrameId('vines')).toBe('vines-green');
		expect(parseFrameId('double-gold')).toBe('double-gold-gold');
		// A laurel's id carries its wreath, so it reads on a device that never downloaded it.
		expect(parseFrameId(laurelId(olive, 'minion'))).toBe(laurelId(olive, 'minion'));
		expect(frameById(laurelId(olive, 'minion'))?.faceRadius).toBe(LAUREL_FACE_RADIUS);
		expect(parseFrameId(laurelId(olive, 'gold', 'shimmer-ccw'))).toBe(
			laurelId(olive, 'gold', 'shimmer-ccw')
		);
		// Sway is gone (Trevor, 2026-10-28): a laurel saved swaying is kept, still.
		expect(parseFrameId(laurelId(olive, 'gold', 'sway'))).toBe(laurelId(olive, 'gold'));
		expect(parseFrameId(`${laurelId(olive, 'gold')}~a~b`)).toBeUndefined();
		expect(parseFrameId(laurelId(olive, 'pink' as LaurelColour))).toBeUndefined();
		// The six laurels the app drew itself are Workshop items now.
		expect(parseFrameId('laurel-olive-gold')).toBeUndefined();
		expect(parseFrameId('laurel')).toBeUndefined();
		expect(parseFrameId('w_laurel_pairs-gold')).toBeUndefined();
		expect(parseFrameId('gilded')).toBeUndefined();
		expect(parseFrameId(3)).toBeUndefined();
		expect(frameById(undefined)).toBeUndefined();
	});

	it('moves only when asked, and keeps its look when the motion changes', () => {
		expect(FRAME_MOTIONS[0].id).toBe('none');
		// Trevor (2026-10-28): "add the additional motion settings".
		for (const motion of ['pulse', 'breathe', 'twinkle', 'regrow', 'flicker'] as const) {
			expect(FRAME_MOTIONS.map(({ id }) => id)).toContain(motion);
			expect(parseFrameId(`vines-gold~${motion}`)).toBe(`vines-gold~${motion}`);
		}
		const still = frameById(laurelId(myrtle, 'silver')) as Frame;
		expect(still.motion).toBeUndefined();
		const turning = restyleFrame(still, { motion: 'rotate-ccw' });
		expect(turning).toMatchObject({
			id: laurelId(myrtle, 'silver', 'rotate-ccw'),
			motion: 'rotate-ccw'
		});
		expect(restyleFrame(turning, { colour: 'demon' }).id).toBe(
			laurelId(myrtle, 'demon', 'rotate-ccw')
		);
		expect(restyleFrame(turning, { motion: 'none' })).toBe(still);
		expect(restyleFrame(seatFrame('none'), { colour: 'gold' }).id).toBe('none');
		expect(frameId('vines', 'gold', 'shimmer')).toBe('vines-gold~shimmer');
	});

	it("shows the player's own frame, else none: there is no board default", () => {
		expect(seatFrame('vines-green').id).toBe('vines-green');
		expect(seatFrame(laurelId(myrtle, 'silver')).id).toBe(laurelId(myrtle, 'silver'));
		expect(seatFrame(undefined).id).toBe('none');
		expect(seatFrame('gone').id).toBe('none');
	});

	it('draws each frame once, laurels with their own smaller face', () => {
		const drawn = frameById(laurelId(olive, 'green'));
		expect(frameById(laurelId(olive, 'green'))).toBe(drawn);
		expect(drawn?.faceRadius).toBeLessThan(FACE_RADIUS);
	});

	it('knows how far the widest frame reaches past the token, the laurels', () => {
		expect(FRAME_REACH).toBeCloseTo((50 / LAUREL_FACE_RADIUS - 1) / 2);
	});

	it('names a laurel seen at the table plainly until its file is on this device', () => {
		const ivy = laurel('ivy');
		const id = laurelId(ivy, 'green');
		expect(frameById(id)?.name).toBe(LAUREL_NAME);
		frameChoices(undefined, 'none', [ivy]);
		expect(frameById(id)?.name).toBe('Ivy');
	});
});
