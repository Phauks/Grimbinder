import { describe, expect, it } from 'vitest';
import { packSoundId } from '#lib/core/sound/soundboard.ts';
import { isSoundId, parsePublicSound, parseTownSound, soundReaches } from './room-sound.ts';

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

	it('keeps that it waits for the sound before', () => {
		const command = { command: 'play', id: 'bell', moment: 'playerDies', after: true };
		expect(parseTownSound(command)).toEqual(command);
		// Whom it is for stays with the room: no device is told whom else a sound went to.
		expect(parseTownSound({ ...command, members: ['m1'], except: ['m2'] })).toEqual(command);
	});

	it('keeps stop, pause and resume', () => {
		expect(parseTownSound({ command: 'stop' })).toEqual({ command: 'stop' });
		expect(parseTownSound({ command: 'pause' })).toEqual({ command: 'pause' });
		expect(parseTownSound({ command: 'resume' })).toEqual({ command: 'resume' });
	});
});

describe('soundReaches', () => {
	const phone = (memberId: string) => ({ role: 'player', memberId });
	const town = { role: 'town' };

	it('goes where Play on says, and never to the Storyteller’s device', () => {
		expect(soundReaches({ to: 'all' }, phone('m1'))).toBe(true);
		expect(soundReaches({ to: 'all' }, town)).toBe(true);
		expect(soundReaches({ to: 'town' }, phone('m1'))).toBe(false);
		expect(soundReaches({ to: 'all' }, { role: 'host' })).toBe(false);
		expect(soundReaches({ to: 'all' }, null)).toBe(false);
	});

	it('sends a player’s own sound to them alone, and the room’s to everyone else', () => {
		const own = { to: 'all', members: ['m1'] };
		expect(soundReaches(own, phone('m1'))).toBe(true);
		expect(soundReaches(own, phone('m2'))).toBe(false);
		expect(soundReaches(own, town)).toBe(false);
		const room = { to: 'all', except: ['m1'] };
		expect(soundReaches(room, phone('m1'))).toBe(false);
		expect(soundReaches(room, phone('m2'))).toBe(true);
		expect(soundReaches(room, town)).toBe(true);
	});
});

// Trevor, 2026-10-30: the Storyteller's device plays nothing, so the public table names the
// day or night recording and the timer's sound for the town and phones to play.
describe('parsePublicSound', () => {
	it('keeps who plays, the recording at a clamped level, and the timer’s sound', () => {
		expect(
			parsePublicSound({
				on: 'phones',
				ambience: { id: 'pack:harbour:night', level: 3 },
				timerSound: 'bell',
				extra: true
			})
		).toEqual({
			on: 'phones',
			ambience: { id: 'pack:harbour:night', level: 1 },
			timerSound: 'bell'
		});
	});

	it('drops a recording the app doesn’t have', () => {
		expect(parsePublicSound({ on: 'all', ambience: { id: 'nowhere', level: 0.5 } })).toEqual({
			on: 'all'
		});
	});

	it('is nothing without devices to play it', () => {
		expect(
			parsePublicSound({ ambience: { id: 'pack:harbour:night', level: 0.5 } })
		).toBeUndefined();
		expect(parsePublicSound({ on: 'device' })).toBeUndefined();
		expect(parsePublicSound(null)).toBeUndefined();
	});
});
