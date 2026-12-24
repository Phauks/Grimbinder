import { describe, expect, it } from 'vitest';
import {
	CLIP_LATE_MS,
	CLIP_MAX_MS,
	CLIP_QUIET_MS,
	cameraStep,
	clipKey,
	clipTimesFit,
	clipType,
	inTheOpen,
	type CameraMoment
} from './camera-clips.ts';

const moment = (over: Partial<CameraMoment>): CameraMoment => ({
	recorded: true,
	open: true,
	cameraOn: true,
	micOn: true,
	talkedAt: 1_000,
	now: 1_000,
	filmingSince: undefined,
	...over
});

describe('filming your own camera while you talk', () => {
	it('starts when you talk with your camera on and recorded', () => {
		expect(cameraStep(moment({}))).toBe('start');
	});

	it('films nothing of someone not recorded, out of the open, with their camera off, muted or quiet', () => {
		expect(cameraStep(moment({ recorded: false }))).toBe('stay');
		expect(cameraStep(moment({ open: false }))).toBe('stay');
		expect(cameraStep(moment({ cameraOn: false }))).toBe('stay');
		expect(cameraStep(moment({ micOn: false }))).toBe('stay');
		expect(cameraStep(moment({ talkedAt: undefined }))).toBe('stay');
		expect(cameraStep(moment({ now: 1_000 + CLIP_QUIET_MS }))).toBe('stay');
	});

	it('keeps filming through a short pause, and stops after a longer one', () => {
		const filming = { filmingSince: 500 };
		expect(cameraStep(moment({ ...filming, now: 1_000 + CLIP_QUIET_MS - 1 }))).toBe('stay');
		expect(cameraStep(moment({ ...filming, now: 1_000 + CLIP_QUIET_MS }))).toBe('stop');
	});

	it('throws the clip away when recording or their yes ends, the camera goes off or they leave the open', () => {
		const filming = { filmingSince: 500 };
		expect(cameraStep(moment({ ...filming, recorded: false }))).toBe('drop');
		expect(cameraStep(moment({ ...filming, cameraOn: false }))).toBe('drop');
		expect(cameraStep(moment({ ...filming, open: false }))).toBe('drop');
	});

	it('ends and sends the clip when they mute themselves', () => {
		expect(cameraStep(moment({ filmingSince: 500, micOn: false }))).toBe('stop');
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

	it('runs forwards, no longer than a clip, from the recording on, and not from the future or long ago', () => {
		const now = 10 ** 9;
		expect(clipTimesFit(now - CLIP_MAX_MS, now, now, 0)).toBe(true);
		expect(clipTimesFit(now, now - 5, now, 0)).toBe(false);
		expect(clipTimesFit(now - CLIP_MAX_MS * 2, now, now, 0)).toBe(false);
		expect(clipTimesFit(now + 10 ** 6, now + 10 ** 6 + 10, now, 0)).toBe(false);
		expect(clipTimesFit(now - 5, now, now, now - 4)).toBe(false);
		expect(clipTimesFit(now - CLIP_LATE_MS - 10, now - CLIP_LATE_MS - 5, now, 0)).toBe(false);
		expect(clipTimesFit(1.5, 2, 10, 0)).toBe(false);
	});

	it('is filed under its recording, whose camera and when', () => {
		expect(clipKey('r1', 'ann b', 42)).toBe('rec/r1/cameras/ann%20b/42');
	});
});

describe('where a camera may be filmed', () => {
	const view = { phase: 'day', here: 'town', rooms: [], people: {}, communication: {} } as never;
	const at = (over: object) => ({ ...(view as object), ...over }) as never;

	it('is Town by day, outside a talk with the Storyteller', () => {
		expect(inTheOpen(view, 'ann')).toBe(true);
		expect(inTheOpen(at({ here: 'library' }), 'ann')).toBe(false);
		expect(inTheOpen(at({ phase: 'night' }), 'ann')).toBe(false);
		expect(inTheOpen(at({ called: true }), 'ann')).toBe(false);
		expect(inTheOpen(undefined, 'ann')).toBe(false);
	});

	it("is not the Storyteller's while they talk with someone apart", () => {
		expect(inTheOpen(view, 'storyteller')).toBe(true);
		expect(inTheOpen(at({ call: ['ann'] }), 'storyteller')).toBe(false);
	});
});
