import { describe, expect, it } from 'vitest';
import { packSoundId } from '#lib/core/sound/soundboard.ts';
import { isSoundId, parsePublicSound, parseTownSound } from './room-sound.ts';

describe('parseTownSound', () => {
	it('keeps a play command for one sound', () => {
		expect(parseTownSound({ command: 'play', id: 'hand-bell' })).toEqual({
			command: 'play',
			id: 'hand-bell'
		});
		expect(parseTownSound({ command: 'play', id: 'x'.repeat(127) })).toBeNull();
		expect(parseTownSound({ command: 'play', id: 'Not a sound' })).toBeNull();
		expect(parseTownSound({ command: 'play' })).toBeNull();
	});

	it('keeps a sound pack’s sound however long its name, and the moment it plays for', () => {
		const id = packSoundId('p'.repeat(60), 's'.repeat(60));
		expect(isSoundId(id)).toBe(true);
		expect(parseTownSound({ command: 'play', id, moment: 'dusk' })).toEqual({
			command: 'play',
			id,
			moment: 'dusk'
		});
		expect(parseTownSound({ command: 'play', id, moment: 'lunch' })).toEqual({
			command: 'play',
			id
		});
	});

	it('keeps stop, pause and resume', () => {
		expect(parseTownSound({ command: 'stop' })).toEqual({ command: 'stop' });
		expect(parseTownSound({ command: 'pause' })).toEqual({ command: 'pause' });
		expect(parseTownSound({ command: 'resume' })).toEqual({ command: 'resume' });
	});
});

// Trevor, 2026-10-30: the Storyteller's device plays nothing, so the public table names the
// day or night recording and the timer's sound for the town and phones to play.
describe('parsePublicSound', () => {
	it('keeps who plays, the recording at a clamped level, and the timer’s sound', () => {
		expect(
			parsePublicSound({
				on: 'phones',
				ambience: { id: 'night-meadow', level: 3 },
				timerSound: 'bell',
				extra: true
			})
		).toEqual({ on: 'phones', ambience: { id: 'night-meadow', level: 1 }, timerSound: 'bell' });
	});

	it('drops a recording the app doesn’t have', () => {
		expect(parsePublicSound({ on: 'all', ambience: { id: 'nowhere', level: 0.5 } })).toEqual({
			on: 'all'
		});
	});

	it('is nothing without devices to play it', () => {
		expect(parsePublicSound({ ambience: { id: 'night-meadow', level: 0.5 } })).toBeUndefined();
		expect(parsePublicSound({ on: 'device' })).toBeUndefined();
		expect(parsePublicSound(null)).toBeUndefined();
	});
});
