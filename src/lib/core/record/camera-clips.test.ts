import { describe, expect, it } from 'vitest';
import {
	CLIP_MAX_MS,
	CLIP_QUIET_MS,
	cameraStep,
	clipKey,
	clipTimesFit,
	clipType,
	type CameraMoment
} from './camera-clips.ts';

const moment = (over: Partial<CameraMoment>): CameraMoment => ({
	recorded: true,
	cameraOn: true,
	talkedAt: 1_000,
	now: 1_000,
	filmingSince: undefined,
	...over
});

describe('filming your own camera while you talk', () => {
	it('starts when you talk with your camera on and recorded', () => {
		expect(cameraStep(moment({}))).toBe('start');
	});

	it('films nothing of someone not recorded, with their camera off, or quiet', () => {
		expect(cameraStep(moment({ recorded: false }))).toBe('stay');
		expect(cameraStep(moment({ cameraOn: false }))).toBe('stay');
		expect(cameraStep(moment({ talkedAt: undefined }))).toBe('stay');
		expect(cameraStep(moment({ now: 1_000 + CLIP_QUIET_MS }))).toBe('stay');
	});

	it('keeps filming through a short pause, and stops after a longer one', () => {
		const filming = { filmingSince: 500 };
		expect(cameraStep(moment({ ...filming, now: 1_000 + CLIP_QUIET_MS - 1 }))).toBe('stay');
		expect(cameraStep(moment({ ...filming, now: 1_000 + CLIP_QUIET_MS }))).toBe('stop');
	});

	it('stops at once when recording or their yes ends, or the camera goes off', () => {
		const filming = { filmingSince: 500 };
		expect(cameraStep(moment({ ...filming, recorded: false }))).toBe('stop');
		expect(cameraStep(moment({ ...filming, cameraOn: false }))).toBe('stop');
	});

	it('ends a clip at its longest, so a long talk goes on in the next one', () => {
		const now = 500 + CLIP_MAX_MS;
		expect(cameraStep(moment({ filmingSince: 500, talkedAt: now, now }))).toBe('stop');
	});
});

describe('a clip as the server takes it', () => {
	it('is WebM or MP4, codecs allowed', () => {
		expect(clipType('video/webm;codecs=vp8')).toBe('video/webm');
		expect(clipType('video/mp4')).toBe('video/mp4');
		expect(clipType('audio/webm')).toBeUndefined();
		expect(clipType(null)).toBeUndefined();
	});

	it('runs forwards, no longer than a clip, and not from the future', () => {
		expect(clipTimesFit(0, CLIP_MAX_MS, 10 ** 9)).toBe(true);
		expect(clipTimesFit(10, 5, 10 ** 9)).toBe(false);
		expect(clipTimesFit(0, CLIP_MAX_MS * 2, 10 ** 9)).toBe(false);
		expect(clipTimesFit(10 ** 9, 10 ** 9 + 10, 0)).toBe(false);
		expect(clipTimesFit(1.5, 2, 10)).toBe(false);
	});

	it('is filed under its recording, whose camera and when', () => {
		expect(clipKey('r1', 'ann b', 42)).toBe('rec/r1/cameras/ann%20b/42');
	});
});
