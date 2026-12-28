import { describe, expect, it } from 'vitest';
import {
	DEFAULT_MOMENT_SOUNDS,
	MADE_SOUNDS,
	SOUND_MOMENTS,
	SOUND_OUTPUTS,
	hearsAmbience,
	heardState,
	parseStorytellerSounds,
	hearsSound,
	parseSoundOutput,
	peopleMoved,
	actionsTaken,
	isGameSound,
	parseMomentSounds,
	type ActionState
} from './soundboard.ts';

describe('the soundboard sounds', () => {
	it('are the made ones and a pack’s, and nothing else', () => {
		for (const id of MADE_SOUNDS) expect(isGameSound(id)).toBe(true);
		expect(isGameSound('pack:harbour:bell')).toBe(true);
		expect(isGameSound('gone')).toBe(false);
		expect(isGameSound('none')).toBe(false);
	});

	// Trevor, 2026-11-19: game moments are on by default; those added for sound packs
	// (2026-12-22) are silent until a sound is chosen.
	it('give the first six moments a default sound that exists, and the rest none', () => {
		const on = SOUND_MOMENTS.filter((moment) => DEFAULT_MOMENT_SOUNDS[moment] !== 'none');
		expect(on).toEqual(['dusk', 'dawn', 'execution', 'timeUp', 'townCall', 'gameEnd']);
		for (const moment of on) expect(isGameSound(DEFAULT_MOMENT_SOUNDS[moment])).toBe(true);
	});
});

describe('parseMomentSounds', () => {
	it('keeps known sounds, made or a pack’s, and none, and defaults anything else', () => {
		expect(
			parseMomentSounds({
				dusk: 'none',
				dawn: 'pack:harbour:bell',
				execution: 'gone',
				timeUp: 'buzzer',
				townCall: 3
			})
		).toEqual({
			...DEFAULT_MOMENT_SOUNDS,
			dusk: 'none',
			dawn: 'pack:harbour:bell',
			execution: DEFAULT_MOMENT_SOUNDS.execution,
			timeUp: 'buzzer',
			townCall: DEFAULT_MOMENT_SOUNDS.townCall
		});
		expect(parseMomentSounds(undefined)).toEqual(DEFAULT_MOMENT_SOUNDS);
	});
});

describe('actionsTaken', () => {
	const at = (change: Partial<ActionState> = {}): ActionState => ({
		phase: 'day',
		executions: 0,
		ended: false,
		dead: [],
		timerRunning: false,
		timerFresh: true,
		...change
	});

	it('hears Start game, End day as Dusk, and the night ending as Dawn', () => {
		expect(actionsTaken(at({ phase: 'setup' }), at({ phase: 'night' }))).toEqual(['gameStart']);
		expect(actionsTaken(at(), at({ phase: 'night' }))).toEqual(['dusk']);
		expect(actionsTaken(at({ phase: 'night' }), at())).toEqual(['dawn']);
	});

	it('hears an execution, not the death it is, and not one undone', () => {
		expect(actionsTaken(at(), at({ executions: 1, dead: ['a'] }))).toEqual(['execution']);
		expect(actionsTaken(at({ executions: 1, dead: ['a'] }), at())).toEqual([]);
	});

	it('hears an execution that ends the day, then Dusk, and never that death again', () => {
		const night = at({ phase: 'night', executions: 1, dead: ['a'] });
		expect(actionsTaken(at(), night)).toEqual(['execution', 'dusk']);
		const heard = heardState(at(), night);
		expect(actionsTaken(heard, at({ executions: 1, dead: ['a'] }))).toEqual(['dawn']);
	});

	it('hears a player die by day, but not come back to life', () => {
		expect(actionsTaken(at({ dead: ['a'] }), at({ dead: ['a', 'b'] }))).toEqual(['playerDies']);
		expect(actionsTaken(at({ dead: ['a'] }), at())).toEqual([]);
	});

	it('keeps a death at night until the day, after Dawn', () => {
		const dusk = at({ phase: 'night', dead: ['a'] });
		const killed = at({ phase: 'night', dead: ['a', 'b'] });
		expect(actionsTaken(dusk, killed)).toEqual([]);
		const heard = heardState(dusk, killed);
		expect(actionsTaken(heard, at({ dead: ['a', 'b'] }))).toEqual(['dawn', 'playerDies']);
		// Saved in the night, no one is heard dying.
		expect(actionsTaken(heard, at({ dead: ['a'] }))).toEqual(['dawn']);
	});

	it('hears the day timer start, but not carry on after a pause', () => {
		const running = at({ timerRunning: true, timerFresh: false });
		expect(actionsTaken(at(), running)).toEqual(['timerStart']);
		expect(actionsTaken(at({ timerFresh: false }), running)).toEqual([]);
	});

	it('hears people join and leave the room', () => {
		expect(peopleMoved(['m1'], ['m1', 'm2'])).toBe('playerJoins');
		expect(peopleMoved(['m1'], [])).toBe('playerLeaves');
		expect(peopleMoved(['m1'], ['m1'])).toBeUndefined();
	});

	it('hears the game ending once, and nothing while it stays ended or is reopened', () => {
		expect(actionsTaken(at({ executions: 1 }), at({ executions: 1, ended: true }))).toEqual([
			'gameEnd'
		]);
		expect(actionsTaken(at({ ended: true }), at({ ended: true, phase: 'night' }))).toEqual([]);
		expect(actionsTaken(at({ ended: true }), at())).toEqual([]);
	});

	it('plays nothing when nothing changed, or for going back to Setup', () => {
		expect(actionsTaken(at(), at())).toEqual([]);
		expect(actionsTaken(at({ phase: 'night' }), at({ phase: 'setup' }))).toEqual([]);
	});
});

// Trevor, 2026-10-30: "Do not play audio from storytellers device ... Only play remote on
// other devices". Play on offers no choice that sounds on the Storyteller's device.
describe('Play on', () => {
	it('names only the room’s other devices', () => {
		expect(SOUND_OUTPUTS).toEqual(['all', 'phones', 'town']);
		expect(hearsSound('all', 'town')).toBe(true);
		expect(hearsSound('all', 'phones')).toBe(true);
		expect(hearsSound('town', 'phones')).toBe(false);
		expect(hearsSound('phones', 'town')).toBe(false);
	});

	it('plays day and night sound on one kind of device, so phones never echo each other', () => {
		expect(hearsAmbience('all', 'town')).toBe(true);
		expect(hearsAmbience('all', 'phones')).toBe(false);
		expect(hearsAmbience('town', 'town')).toBe(true);
		expect(hearsAmbience('town', 'phones')).toBe(false);
		expect(hearsAmbience('phones', 'phones')).toBe(true);
		expect(hearsAmbience('phones', 'town')).toBe(false);
	});

	it('plays the day or night recording on the devices of players who are apart', () => {
		expect(hearsAmbience('all', 'phones', true)).toBe(true);
		expect(hearsAmbience('all', 'town', true)).toBe(true);
		expect(hearsAmbience('phones', 'phones', true)).toBe(true);
		expect(hearsAmbience('town', 'phones', true)).toBe(false);
		expect(hearsAmbience('phones', 'town', true)).toBe(false);
	});

	it('moves an older build’s choice off the Storyteller’s device', () => {
		expect(parseSoundOutput('device')).toBeUndefined();
		expect(parseSoundOutput('both')).toBe('town');
		expect(parseSoundOutput('phones')).toBe('phones');
		expect(parseSoundOutput(7)).toBeUndefined();
	});
});

describe('a player’s answer to the Storyteller’s sounds', () => {
	it('keeps on or off, and reads anything else as not asked yet', () => {
		expect(parseStorytellerSounds('on')).toBe('on');
		expect(parseStorytellerSounds('off')).toBe('off');
		expect(parseStorytellerSounds(undefined)).toBeUndefined();
		expect(parseStorytellerSounds('yes')).toBeUndefined();
	});
});
