import { describe, expect, it } from 'vitest';
import type { GameData } from '#lib/core/data/game-data.ts';
import { checkSharedFile } from '#lib/core/modes/shared-file.ts';
import { fitsKind } from '#lib/core/workshop/workshop.ts';
import {
	clockText,
	isClockFile,
	MAX_CLOCK_CHARS,
	readClockFile,
	type ClockFile
} from './clock-file.ts';
import moon from './full-moon.fixture.json' with { type: 'json' };

// Trevor (2026-12-22): "Allow workshop item to replace the clock for nominations", then "A to
// start": a creator's own face and hand. A clock is pictures, colours and numbers, never code.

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
