import { describe, expect, it } from 'vitest';
import {
	formatRoomCode,
	makeRoomCode,
	normaliseRoomCode,
	ROOM_CODE_LENGTH,
	SAMPLE_ROOM_CODE,
	scannedRoom
} from './room-code.ts';

describe('room codes', () => {
	it('accepts six digits with spaces or dashes between them', () => {
		expect(normaliseRoomCode(' 482 913 ')).toBe('482913');
		expect(normaliseRoomCode('482-913')).toBe('482913');
	});

	it('rejects letters and wrong lengths', () => {
		expect(normaliseRoomCode('48291')).toBeNull();
		expect(normaliseRoomCode('4829130')).toBeNull();
		expect(normaliseRoomCode('48291O')).toBeNull();
		expect(normaliseRoomCode('../../x')).toBeNull();
	});

	it('shows codes as two groups of three', () => {
		expect(formatRoomCode('482913')).toBe('482 913');
	});

	it('makes codes that it accepts, including leading zeros', () => {
		let seed = 0;
		const random = () => (seed = (seed + 0.137) % 1);
		for (let i = 0; i < 50; i++) {
			const code = makeRoomCode(random);
			expect(code).toHaveLength(ROOM_CODE_LENGTH);
			expect(normaliseRoomCode(code)).toBe(code);
		}
		expect(makeRoomCode(() => 0)).toBe('000000');
		expect(makeRoomCode(() => 0.9999999)).toBe('999999');
	});

	it('never gives a room the code the tour shows', () => {
		const digits = [...SAMPLE_ROOM_CODE, ...'482913'].map((d) => Number(d) / 10 + 0.05);
		expect(makeRoomCode(() => digits.shift()!)).toBe('482913');
	});
});

describe('scanned codes (plan J2)', () => {
	it('reads a code on its own', () => {
		expect(scannedRoom(' 482 913 ')).toEqual({ kind: 'join', code: '482913' });
	});

	it("reads the Share screen's link to Join game, the code in its hash", () => {
		expect(scannedRoom(`https://grimbinder.com/join#${'482913'}`)).toEqual({
			kind: 'join',
			code: '482913'
		});
		expect(scannedRoom(`https://beta.example.dev/app/join/#${'482913'}`)).toEqual({
			kind: 'join',
			code: '482913'
		});
		expect(scannedRoom('https://grimbinder.com/join#48291')).toBeNull();
		expect(scannedRoom('https://grimbinder.com/join')).toBeNull();
	});

	it("reads the Share screen's older players link from any copy of the app", () => {
		expect(scannedRoom('https://grimbinder.com/join/482913')).toEqual({
			kind: 'join',
			code: '482913'
		});
		expect(scannedRoom('https://beta.example.dev/app/join/482913/')).toEqual({
			kind: 'join',
			code: '482913'
		});
	});

	it('turns down anything else', () => {
		expect(scannedRoom('hello')).toBeNull();
		// Grim view's old link: Grim view is now given per person (2026-11-16).
		expect(scannedRoom('https://grimbinder.com/watch/482913#k3y')).toBeNull();
		expect(scannedRoom('https://grimbinder.com/play#e=bmr')).toBeNull();
		expect(scannedRoom('https://grimbinder.com/join/48291')).toBeNull();
		expect(scannedRoom('javascript:alert(1)//join/482913')).toBeNull();
		expect(scannedRoom('ftp://x/join/482913')).toBeNull();
	});
});
