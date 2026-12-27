import { describe, expect, it } from 'vitest';
import type { GameData } from '#lib/core/data/game-data.ts';
import { checkSharedFile } from '#lib/core/modes/shared-file.ts';
import { fitsKind } from '#lib/core/workshop/workshop.ts';
import {
	clockText,
	isClockFile,
	MAX_CLOCK_CHARS,
	MAX_CLOCK_SOUND_CHARS,
	readClockFile,
	type ClockFile
} from './clock-file.ts';
import moon from './full-moon.fixture.json' with { type: 'json' };

// Trevor (2026-12-22): "Allow workshop item to replace the clock for nominations", then "A to
// start": a creator's own face and hand. A clock is pictures, colours and numbers, never code.

const SOUND = 'data:audio/mpeg;base64,SUQz';

const problemOf = (file: unknown) => {
	const read = readClockFile(file);
	return read.ok ? 'fine' : read.problem;
};
const withHand = (hand: Record<string, unknown>) => ({ ...moon, hand: { ...moon.hand, ...hand } });

describe('nomination clock files', () => {
	it('reads a clock, whole, and writes it back the same', () => {
		expect(isClockFile(moon)).toBe(true);
		const read = readClockFile(moon);
		expect(read).toEqual({ ok: true, clock: moon });
		expect(JSON.parse(clockText((read as { clock: ClockFile }).clock))).toEqual(moon);
		expect(fitsKind('nomination-clock', moon)).toBe(true);
		expect(checkSharedFile('nomination-clock', moon, {} as GameData)).toEqual({
			ok: true,
			file: moon
		});
	});

	it('leaves out what it does not know, so a later part of the format does no harm', () => {
		expect(
			readClockFile({ ...moon, script: 'alert(1)', hand: { ...moon.hand, sound: 1 } })
		).toEqual({ ok: true, clock: moon });
	});

	it('may hold every other part of the clock, each on its own', () => {
		const extras = {
			behind: moon.face,
			enough: { face: moon.face, numbers: '#fff4e8' },
			plate: { ...moon.hand, width: undefined, text: '#eef2ff' },
			marks: { raised: moon.face, counted: moon.face, nominator: moon.face, nominated: moon.face },
			sounds: { vote: SOUND, enough: SOUND }
		};
		const whole = JSON.parse(JSON.stringify({ ...moon, ...extras }));
		expect(readClockFile(whole)).toEqual({ ok: true, clock: whole });
		for (const part of Object.keys(extras) as (keyof typeof extras)[])
			expect(problemOf({ ...moon, [part]: extras[part] }), part).toBe('fine');
		// An empty set of marks or sounds is none.
		expect(readClockFile({ ...moon, marks: {}, sounds: { boo: 1 } })).toEqual({
			ok: true,
			clock: moon
		});
	});

	it('says which other part is wrong', () => {
		const where = (extra: object) => {
			const read = readClockFile({ ...moon, ...extra });
			return read.ok ? 'fine' : `${read.problem} ${read.where}`;
		};
		const link = 'https://example.com/x.png';
		expect(where({ behind: link })).toBe('bad-picture behind');
		expect(where({ enough: { face: link, numbers: '#ffffff' } })).toBe('bad-picture enough.face');
		expect(where({ enough: { face: moon.face } })).toBe('bad-color enough.numbers');
		expect(where({ plate: { picture: moon.face, base: 9999, tip: 0, text: '#ffffff' } })).toBe(
			'bad-plate plate'
		);
		expect(where({ plate: { ...moon.hand, text: 'red' } })).toBe('bad-color plate.text');
		expect(where({ marks: { counted: link } })).toBe('bad-picture marks.counted');
		expect(where({ sounds: { vote: 'https://example.com/x.mp3' } })).toBe('bad-sound sounds.vote');
		expect(where({ sounds: { enough: SOUND + 'A'.repeat(MAX_CLOCK_SOUND_CHARS) } })).toBe(
			'bad-sound sounds.enough'
		);
	});

	it('may light a bulb or a segment for each player; anything else is a line', () => {
		for (const rim of ['bulbs', 'segments'])
			expect(readClockFile({ ...moon, rim })).toEqual({ ok: true, clock: { ...moon, rim } });
		for (const rim of ['candles', true, null])
			expect(readClockFile({ ...moon, rim })).toEqual({ ok: true, clock: moon });
	});

	it('may be a scene, a picture for each stage of the vote, in place of a clock', () => {
		const { face, hand, colors, ticks, ...named } = moon;
		const scene = { none: face, enough: hand.picture };
		expect(readClockFile({ ...named, scene })).toEqual({ ok: true, clock: { ...named, scene } });
		const whole = { ...named, scene: { ...scene, third: face, twoThirds: face } };
		expect(readClockFile(whole)).toEqual({ ok: true, clock: whole });
		// It has none of a clock's own parts, but may have marks and sounds.
		const marks = { counted: face };
		const both = { ...named, face, hand, colors, ticks, behind: face, scene, marks };
		expect(readClockFile(both)).toEqual({ ok: true, clock: { ...named, scene, marks } });
		for (const [part, wrong] of [
			['none', { enough: face }],
			['enough', { none: face }],
			['third', { ...scene, third: 'https://example.com/x.png' }]
		] as const)
			expect(readClockFile({ ...named, scene: wrong })).toEqual({
				ok: false,
				problem: 'bad-picture',
				where: `scene.${part}`
			});
	});

	it('says what is wrong with a file', () => {
		expect(problemOf({ kind: 'theme' })).toBe('not-clock');
		expect(problemOf({ ...moon, format: 2 })).toBe('other-format');
		expect(problemOf({ ...moon, id: 'Bad Id' })).toBe('no-id');
		expect(problemOf({ ...moon, name: ' ' })).toBe('no-name');
		expect(problemOf({ ...moon, about: 'x'.repeat(2001) })).toBe('too-long');
		expect(problemOf({ ...moon, note: 'x'.repeat(MAX_CLOCK_CHARS) })).toBe('too-large');
		expect(fitsKind('nomination-clock', { ...moon, face: undefined })).toBe(false);
	});

	it('holds its pictures itself: no link, no SVG, nothing that ends a style', () => {
		for (const picture of [
			undefined,
			'https://example.com/face.png',
			'data:image/svg+xml;base64,PHN2Zz4=',
			`${moon.face}) ; background: url(https://example.com/x`
		]) {
			expect(problemOf({ ...moon, face: picture }), String(picture)).toBe('bad-picture');
			expect(problemOf(withHand({ picture })), String(picture)).toBe('bad-picture');
		}
	});

	it('needs ends that leave some of the hand to stretch, and a size within the limits', () => {
		expect(problemOf(withHand({ base: 100, tip: 60 }))).toBe('bad-hand');
		expect(problemOf(withHand({ tip: 1.5 }))).toBe('bad-hand');
		expect(problemOf(withHand({ base: -1 }))).toBe('bad-hand');
		expect(problemOf(withHand({ width: 0 }))).toBe('bad-hand');
		expect(problemOf(withHand({ width: Number.NaN }))).toBe('bad-hand');
		expect(problemOf(withHand({ width: 9 }))).toBe('bad-hand');
	});

	it('takes only six-digit hex colours', () => {
		for (const marks of [undefined, 'red', '#fff', 'var(--evil)', '#123456; color: red'])
			expect(problemOf({ ...moon, colors: { ...moon.colors, marks } }), String(marks)).toBe(
				'bad-color'
			);
	});
});
