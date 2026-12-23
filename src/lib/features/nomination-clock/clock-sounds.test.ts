import { describe, expect, it } from 'vitest';
import type { ClockFile } from '#lib/core/nomination-clock/clock-file.ts';
import moon from '#lib/core/nomination-clock/full-moon.fixture.json' with { type: 'json' };
import { isGameSound, parsePackSoundId } from '#lib/core/sound/soundboard.ts';
import { clockSound, clockSoundPack } from './clock-sounds.ts';

const [vote, enough] = ['data:audio/mpeg;base64,AAAA', 'data:audio/mpeg;base64,BBBB'];
const clock = (sounds?: ClockFile['sounds']) => ({ ...moon, sounds }) as ClockFile;
/** The recording a device with the clock finds for what `clockSound` names. */
function heard(sounds: ClockFile['sounds'], reachedEnough: boolean) {
	const id = clockSound(clock(sounds), reachedEnough);
	if (id === undefined) return undefined;
	expect(isGameSound(id)).toBe(true);
	const named = parsePackSoundId(id);
	const pack = clockSoundPack(clock(sounds));
	expect(pack?.id).toBe(named?.pack);
	return pack?.sounds.find((sound) => sound.id === named?.sound)?.audio;
}

describe("a nomination clock's sounds", () => {
	it('plays its vote sound for each vote, and its other once there are enough', () => {
		expect(heard({ vote, enough }, false)).toBe(vote);
		expect(heard({ vote, enough }, true)).toBe(enough);
	});

	it('leaves what it has no sound for to the moment', () => {
		expect(heard({ vote }, true)).toBe(vote);
		expect(heard({ enough }, false)).toBeUndefined();
		expect(heard(undefined, true)).toBeUndefined();
		expect(clockSoundPack(clock())).toBeUndefined();
	});
});
